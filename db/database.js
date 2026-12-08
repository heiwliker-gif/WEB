const { Pool } = require('pg');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

function createDatabase({ categoriesSeed, brandsSeed, sqlitePath, projectDir }) {
  const CATEGORIES_SEED = categoriesSeed;
  const BRANDS_SEED = brandsSeed;
  const pool = new Pool({
    host: process.env.TECHSHOP_DB_HOST || 'localhost',
    port: Number(process.env.TECHSHOP_DB_PORT || 5432),
    database: process.env.TECHSHOP_DB_NAME || 'demo',
    user: process.env.TECHSHOP_DB_USER || 'postgres',
    password: process.env.TECHSHOP_DB_PASSWORD
  });
  let sqlite = null;
  function runSqliteQuery(db, sql, params = []) {
    const prepared = sql.replace(/\$(\d+)/g, '?$1').replace(/::[a-z_ ]+/gi, '');
    const statement = db.prepare(prepared);
    if (/^\s*(SELECT|WITH)\b/i.test(prepared) || /\bRETURNING\b/i.test(prepared)) {
      return { rows: statement.all(...params) };
    }
    const result = statement.run(...params);
    return { rows: [], rowCount: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
  }

  /** Выполняет параметризованный SQL-запрос через активный движок (PostgreSQL или SQLite). */
  function query(sql, params = []) {
    if (!sqlite) return pool.query(sql, params);
    return runSqliteQuery(sqlite, sql, params);
  }

  /** Выполняет callback внутри SQL-транзакции (BEGIN / COMMIT / ROLLBACK). */
  async function withTransaction(work) {
    if (!sqlite) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work((sql, params = []) => client.query(sql, params));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      const result = await work((sql, params = []) => runSqliteQuery(sqlite, sql, params));
      sqlite.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        sqlite.exec('ROLLBACK');
      } catch (_) {}
      throw err;
    }
  }

  async function seedDictionaries(execFn) {
    for (const cat of CATEGORIES_SEED) {
      await execFn(
        'INSERT INTO categories (name, name_kk, name_en, type) VALUES ($1,$2,$3,$4) ON CONFLICT (name) DO NOTHING',
        [cat.name, cat.name_kk, cat.name_en, cat.type]
      );
    }
    for (const brand of BRANDS_SEED) {
      await execFn(
        'INSERT INTO brands (slug, name, country) VALUES ($1,$2,$3) ON CONFLICT (slug) DO NOTHING',
        [brand.slug, brand.name, brand.country]
      );
    }
  }

  /** Миграция legacy-таблицы products (cat/type/brand -> category_id/brand_id) в PostgreSQL. */
  async function migrateLegacyPgProductsIfNeeded() {
    const colsRes = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products'"
    );
    if (!colsRes.rows.length) return;
    const cols = new Set(colsRes.rows.map((r) => r.column_name));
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

  function initSqliteSchema() {
    sqlite = new DatabaseSync(sqlitePath);
    sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL,
      name_kk TEXT NOT NULL, name_en TEXT NOT NULL, type TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS brands (
      id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL, country TEXT NOT NULL DEFAULT 'Global'
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, login TEXT UNIQUE NOT NULL,
      type TEXT, pass_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'customer',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      brand_id INTEGER NOT NULL REFERENCES brands(id),
      photo TEXT, name TEXT NOT NULL, name_kk TEXT, name_en TEXT,
      description TEXT NOT NULL DEFAULT '', description_kk TEXT NOT NULL DEFAULT '', description_en TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL CHECK (price > 0), old_price INTEGER,
      stock INTEGER NOT NULL DEFAULT 25 CHECK (stock >= 0),
      rating REAL NOT NULL DEFAULT 0, reviews INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'new', total_price INTEGER NOT NULL DEFAULT 0,
      shipping_address TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      qty INTEGER NOT NULL CHECK (qty > 0), unit_price INTEGER NOT NULL CHECK (unit_price > 0),
      UNIQUE (order_id, product_id)
    );
    CREATE TABLE IF NOT EXISTS favorites (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, product_id)
    );
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, product_id)
    );
  `);
    const userColumns = new Set(
      sqlite
        .prepare('PRAGMA table_info(users)')
        .all()
        .map((column) => column.name)
    );
    if (!userColumns.has('role')) {
      sqlite.exec(
        "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin'))"
      );
    }
    const productColumns = new Set(
      sqlite
        .prepare('PRAGMA table_info(products)')
        .all()
        .map((column) => column.name)
    );
    for (const [column, definition] of Object.entries({
      description: "TEXT NOT NULL DEFAULT ''",
      description_kk: "TEXT NOT NULL DEFAULT ''",
      description_en: "TEXT NOT NULL DEFAULT ''"
    })) {
      if (!productColumns.has(column)) sqlite.exec(`ALTER TABLE products ADD COLUMN ${column} ${definition}`);
    }
  }

  async function initDb() {
    if (process.env.TECHSHOP_DB_ENGINE === 'sqlite') {
      initSqliteSchema();
      await seedDictionaries(query);
      console.log('Используется SQLite:', sqlitePath);
      return;
    }
    try {
      await migrateLegacyPgProductsIfNeeded();
      const schemaSql = fs.readFileSync(path.join(projectDir, 'sql', 'schema.sql'), 'utf8');
      await pool.query(schemaSql);
      await seedDictionaries((sql, params) => pool.query(sql, params));
      console.log('PostgreSQL подключён, нормализованная схема (8 таблиц, VIEW, триггеры, индексы) готова');
    } catch (e) {
      await pool.end().catch(() => {});
      initSqliteSchema();
      await seedDictionaries(query);
      console.warn('PostgreSQL недоступен; переключаюсь на SQLite:', e.message);
    }
  }

  async function close() {
    if (sqlite) {
      sqlite.close();
      sqlite = null;
    }
    await pool.end().catch(() => {});
  }

  return { pool, query, withTransaction, initDb, isSqlite: () => Boolean(sqlite), close };
}

module.exports = createDatabase;
