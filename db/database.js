const { Pool } = require('pg');
const fs = require('node:fs');
const path = require('node:path');

function createDatabase({ categoriesSeed, brandsSeed, projectDir }) {
  const password = process.env.TECHSHOP_DB_PASSWORD;
  if (!password) {
    throw new Error('Задайте TECHSHOP_DB_PASSWORD в .env перед запуском PostgreSQL');
  }

  const pool = new Pool({
    host: process.env.TECHSHOP_DB_HOST || 'localhost',
    port: Number(process.env.TECHSHOP_DB_PORT || 5432),
    database: process.env.TECHSHOP_DB_NAME || 'techshop',
    user: process.env.TECHSHOP_DB_USER || 'postgres',
    password
  });

  function query(sql, params = []) {
    return pool.query(sql, params);
  }

  async function withTransaction(work) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work((sql, params = []) => client.query(sql, params));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async function seedDictionaries(execFn) {
    for (const category of categoriesSeed) {
      await execFn(
        'INSERT INTO categories (name, name_kk, name_en, type) VALUES ($1,$2,$3,$4) ON CONFLICT (name) DO NOTHING',
        [category.name, category.name_kk, category.name_en, category.type]
      );
    }
    for (const brand of brandsSeed) {
      await execFn(
        'INSERT INTO brands (slug, name, country) VALUES ($1,$2,$3) ON CONFLICT (slug) DO NOTHING',
        [brand.slug, brand.name, brand.country]
      );
    }
  }

  // Переносит старую таблицу товаров в нормализованную PostgreSQL-схему.
  async function migrateLegacyPgProductsIfNeeded() {
    const colsRes = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products'"
    );
    if (!colsRes.rows.length) return;
    const cols = new Set(colsRes.rows.map((row) => row.column_name));
    if (cols.has('category_id') && cols.has('brand_id')) return;

    await pool.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id SERIAL PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        name_kk TEXT NOT NULL,
        name_en TEXT NOT NULL,
        type TEXT UNIQUE NOT NULL
      );
      CREATE TABLE IF NOT EXISTS brands (
        id SERIAL PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        country TEXT NOT NULL DEFAULT 'Global'
      );
    `);
    await seedDictionaries((sql, params) => pool.query(sql, params));

    await pool.query(`
      ALTER TABLE products ADD COLUMN IF NOT EXISTS category_id INTEGER;
      ALTER TABLE products ADD COLUMN IF NOT EXISTS brand_id INTEGER;
      ALTER TABLE products ADD COLUMN IF NOT EXISTS stock INTEGER NOT NULL DEFAULT 25;
      ALTER TABLE products ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
    `);

    if (cols.has('cat')) {
      await pool.query(
        'UPDATE products p SET category_id = c.id FROM categories c WHERE c.name = p.cat AND p.category_id IS NULL'
      );
    }
    if (cols.has('brand')) {
      await pool.query(
        'UPDATE products p SET brand_id = b.id FROM brands b WHERE b.slug = p.brand AND p.brand_id IS NULL'
      );
    }

    await pool.query(`
      ALTER TABLE products ALTER COLUMN category_id SET NOT NULL;
      ALTER TABLE products ALTER COLUMN brand_id SET NOT NULL;
      ALTER TABLE products ALTER COLUMN rating TYPE NUMERIC(3, 2) USING LEAST(5, GREATEST(0, ROUND(rating::numeric, 2)));
      ALTER TABLE products DROP COLUMN IF EXISTS cat;
      ALTER TABLE products DROP COLUMN IF EXISTS type;
      ALTER TABLE products DROP COLUMN IF EXISTS brand;
    `);
  }

  async function initDb() {
    await migrateLegacyPgProductsIfNeeded();
    const schemaSql = fs.readFileSync(path.join(projectDir, 'sql', 'schema.sql'), 'utf8');
    await pool.query(schemaSql);
    await seedDictionaries((sql, params) => pool.query(sql, params));
    console.log('Подключён PostgreSQL; схема, VIEW, триггеры и индексы готовы');
  }

  async function close() {
    await pool.end().catch(() => {});
  }

  return { pool, query, withTransaction, initDb, close };
}

module.exports = createDatabase;
