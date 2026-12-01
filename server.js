const express = require('express');
const { Pool } = require('pg');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const { randomBytes } = require('crypto');
const path = require('path');

// Пароль PostgreSQL можно передать через переменную окружения TECHSHOP_DB_PASSWORD.
const pool = new Pool({
  host: 'localhost',
  port: 5432,
  database: 'demo',
  user: 'postgres',
  password: process.env.TECHSHOP_DB_PASSWORD || 'ВАШ_ПАРОЛЬ'
});
let sqlite = null;
const sessions = new Map();
const SESSION_TTL = 8 * 60 * 60 * 1000;
const PRODUCT_COLUMNS = 'id, cat, type, brand, photo, name, name_kk, name_en, price, old_price AS old, rating, reviews';

const PRODUCT_CATEGORIES = ['Смартфоны', 'Ноутбуки', 'Телевизоры', 'Бытовая техника', 'Наушники', 'Игры'];
const PRODUCT_TYPES = ['phone', 'laptop', 'tv', 'washer', 'headphones', 'gamepad'];
const CATEGORY_TYPES = {
  'Смартфоны':'phone', 'Ноутбуки':'laptop', 'Телевизоры':'tv',
  'Бытовая техника':'washer', 'Наушники':'headphones', 'Игры':'gamepad'
};
const PRODUCT_BRANDS = ['apple', 'samsung', 'sony', 'lg', 'xiaomi', 'asus', 'bosch', 'playstation'];

const SEED_PRODUCTS = [
  { cat: 'Смартфоны', type: 'phone', brand: 'apple', photo: 'IPhone 17 Pro Max (cropped).jpg', name: 'Apple iPhone 17 Pro Max 1 ТБ', name_kk: 'Apple iPhone 17 Pro Max 1 ТБ', name_en: 'Apple iPhone 17 Pro Max 1 TB', price: 899990, old: 999990, rating: 5.0, reviews: 12 },
  { cat: 'Игры', type: 'gamepad', brand: 'playstation', photo: 'DualSense Edge Controller.jpg', name: 'Беспроводной контроллер DualSense Edge (PS5)', name_kk: 'PS5 үшін DualSense Edge сымсыз контроллері', name_en: 'DualSense Edge Wireless Controller for PS5', price: 129990, old: null, rating: 4.9, reviews: 86 },
  { cat: 'Ноутбуки', type: 'laptop', brand: 'asus', photo: 'Ordinateur portable asus.jpg', name: 'ASUS ROG Strix SCAR 18" i9 / 64 ГБ / 4 ТБ RTX 4090', name_kk: 'ASUS ROG Strix SCAR 18" i9 / 64 ГБ / 4 ТБ RTX 4090', name_en: 'ASUS ROG Strix SCAR 18" i9 / 64 GB / 4 TB RTX 4090', price: 1849990, old: 1999990, rating: 4.9, reviews: 22 },
  { cat: 'Смартфоны', type: 'phone', brand: 'samsung', photo: 'Samsung Galaxy Z Fold 6.jpg', name: 'Samsung Galaxy Z Fold 6 512 ГБ, серый', name_kk: 'Samsung Galaxy Z Fold 6 512 ГБ, сұр', name_en: 'Samsung Galaxy Z Fold 6 512 GB, gray', price: 679990, old: null, rating: 4.8, reviews: 31 },
  { cat: 'Телевизоры', type: 'tv', brand: 'lg', photo: 'LG 4K Curved OLED TV (15021278560).jpg', name: 'LG OLED evo 65" 4K Smart TV', name_kk: 'LG OLED evo 65" 4K Smart теледидары', name_en: 'LG OLED evo 65" 4K Smart TV', price: 749990, old: 889990, rating: 4.9, reviews: 97 },
  { cat: 'Наушники', type: 'headphones', brand: 'sony', photo: 'Sony-WH-1000XM3-kabellose-Bluetooth-Noise-Cancelling-Kopfhoerer.4.jpg', name: 'Sony WH-1000XM6 беспроводные с шумоподавлением', name_kk: 'Sony WH-1000XM6 шуды басатын сымсыз құлаққаптары', name_en: 'Sony WH-1000XM6 Wireless Noise-Canceling Headphones', price: 169990, old: null, rating: 5.0, reviews: 42 },
  { cat: 'Бытовая техника', type: 'washer', brand: 'bosch', photo: 'Lavatrice_Bosch.JPG', name: 'Стиральная машина Bosch Serie 6 9 кг', name_kk: 'Bosch Serie 6 9 кг кір жуғыш машинасы', name_en: 'Bosch Serie 6 9 kg Washing Machine', price: 459990, old: 499990, rating: 4.7, reviews: 15 },
  { cat: 'Смартфоны', type: 'phone', brand: 'xiaomi', photo: 'Xiaomi_15_Ultra.jpg', name: 'Xiaomi 15 Ultra 16/512 ГБ, чёрный', name_kk: 'Xiaomi 15 Ultra 16/512 ГБ, қара', name_en: 'Xiaomi 15 Ultra 16/512 GB, black', price: 499990, old: null, rating: 4.7, reviews: 65 }
];

// Один адаптер для PostgreSQL и встроенной SQLite.
function query(sql, params = []) {
  if (!sqlite) return pool.query(sql, params);
  const statement = sqlite.prepare(sql.replace(/\$(\d+)/g, '?$1'));
  if (/^\s*SELECT\b/i.test(sql) || /\bRETURNING\b/i.test(sql))
    return { rows: statement.all(...params) };
  const result = statement.run(...params);
  return { rows: [], rowCount: Number(result.changes) };
}

async function seedProductsIfEmpty() {
  const result = await query('SELECT COUNT(*) AS total FROM products');
  if (Number(result.rows[0].total) > 0) return;
  for (const product of SEED_PRODUCTS) {
    await query(
      'INSERT INTO products (cat, type, brand, photo, name, name_kk, name_en, price, old_price, rating, reviews) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
      [product.cat, product.type, product.brand, product.photo, product.name, product.name_kk, product.name_en, product.price, product.old, product.rating, product.reviews]
    );
  }
}

async function translateSeedProducts() {
  for (const product of SEED_PRODUCTS) {
    await query(
      'UPDATE products SET name_kk=$1, name_en=$2 WHERE name=$3 AND (name_kk IS NULL OR name_en IS NULL)',
      [product.name_kk, product.name_en, product.name]
    );
  }
}

async function promoteFirstUserIfNoAdmin() {
  const admins = await query("SELECT id FROM users WHERE role = $1 LIMIT 1", ['admin']);
  if (admins.rows.length) return;
  const first = await query('SELECT id FROM users ORDER BY id LIMIT 1');
  if (first.rows[0]) {
    await query('UPDATE users SET role = $1 WHERE id = $2', ['admin', first.rows[0].id]);
    console.log('Первый аккаунт назначен администратором каталога');
  }
}

async function initDb() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        login TEXT UNIQUE NOT NULL,
        type TEXT,
        pass_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'customer',
        created_at TIMESTAMPTZ DEFAULT now()
      )`);
    await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer'");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        cat TEXT NOT NULL,
        type TEXT NOT NULL,
        brand TEXT NOT NULL,
        photo TEXT,
        name TEXT NOT NULL,
        name_kk TEXT,
        name_en TEXT,
        price INTEGER NOT NULL CHECK (price > 0),
        old_price INTEGER,
        rating DOUBLE PRECISION NOT NULL DEFAULT 0,
        reviews INTEGER NOT NULL DEFAULT 0
      )`);
    await pool.query('ALTER TABLE products ADD COLUMN IF NOT EXISTS name_kk TEXT');
    await pool.query('ALTER TABLE products ADD COLUMN IF NOT EXISTS name_en TEXT');
    console.log('PostgreSQL подключён, таблицы users и products готовы');
  } catch (e) {
    await pool.end().catch(() => {});
    sqlite = new DatabaseSync(path.join(__dirname, 'techshop.sqlite'));
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        login TEXT UNIQUE NOT NULL,
        type TEXT,
        pass_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'customer',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`);
    try {
      sqlite.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer'");
    } catch (migrationError) {
      if (!/duplicate column name/i.test(migrationError.message)) throw migrationError;
    }
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cat TEXT NOT NULL,
        type TEXT NOT NULL,
        brand TEXT NOT NULL,
        photo TEXT,
        name TEXT NOT NULL,
        name_kk TEXT,
        name_en TEXT,
        price INTEGER NOT NULL CHECK (price > 0),
        old_price INTEGER,
        rating REAL NOT NULL DEFAULT 0,
        reviews INTEGER NOT NULL DEFAULT 0
      )`);
    for (const column of ['name_kk', 'name_en']) {
      try { sqlite.exec(`ALTER TABLE products ADD COLUMN ${column} TEXT`); }
      catch (migrationError) {
        if (!/duplicate column name/i.test(migrationError.message)) throw migrationError;
      }
    }
    console.log('PostgreSQL недоступен; использую SQLite в techshop.sqlite');
  }
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function createSession(user) {
  const token = randomBytes(32).toString('hex');
  sessions.set(token, { userId: user.id, expiresAt: Date.now() + SESSION_TTL });
  return token;
}

async function requireAuth(req, res, next) {
  const token = (req.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
  const session = token && sessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (token) sessions.delete(token);
    return res.status(401).json({ error: 'Войдите в аккаунт заново' });
  }
  try {
    const result = await query('SELECT id, name, login, role FROM users WHERE id = $1', [session.userId]);
    if (!result.rows[0]) {
      sessions.delete(token);
      return res.status(401).json({ error: 'Аккаунт не найден' });
    }
    req.user = result.rows[0];
    next();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin')
    return res.status(403).json({ error: 'Управление каталогом доступно только администратору' });
  next();
}

function parseProduct(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return { error: 'Передайте данные товара' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const nameKk = typeof input.name_kk === 'string' ? input.name_kk.trim() : '';
  const nameEn = typeof input.name_en === 'string' ? input.name_en.trim() : '';
  const photo = input.photo == null || input.photo === '' ? null : typeof input.photo === 'string' ? input.photo.trim() : undefined;
  const price = Number(input.price);
  const old = input.old == null || input.old === '' ? null : Number(input.old);
  const rating = Number(input.rating ?? 0);
  const reviews = Number(input.reviews ?? 0);
  if (!name || name.length > 200) return { error: 'Укажите название товара (до 200 символов)' };
  if (!nameKk || !nameEn) return { error: 'Укажите названия на казахском и английском языках' };
  if (nameKk.length > 200 || nameEn.length > 200) return { error: 'Переведённые названия: максимум 200 символов' };
  if (!PRODUCT_CATEGORIES.includes(input.cat)) return { error: 'Выберите категорию из списка' };
  if (!PRODUCT_TYPES.includes(input.type)) return { error: 'Выберите тип товара из списка' };
  if (CATEGORY_TYPES[input.cat] !== input.type) return { error: 'Тип товара не соответствует категории' };
  if (!PRODUCT_BRANDS.includes(input.brand)) return { error: 'Выберите бренд из списка' };
  if (photo === undefined || (photo && photo.length > 200)) return { error: 'Ссылка на фото слишком длинная или имеет неверный формат' };
  if (!Number.isSafeInteger(price) || price < 1) return { error: 'Цена должна быть целым числом больше нуля' };
  if (old !== null && (!Number.isSafeInteger(old) || old < price)) return { error: 'Старая цена должна быть не меньше текущей' };
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) return { error: 'Рейтинг должен быть от 0 до 5' };
  if (!Number.isSafeInteger(reviews) || reviews < 0) return { error: 'Число отзывов не может быть отрицательным' };
  return { value: { name, name_kk:nameKk, name_en:nameEn, cat: input.cat, type: input.type, brand: input.brand, photo, price, old, rating, reviews } };
}

// Создание аккаунта. Первый аккаунт становится администратором каталога.
app.post('/api/register', async (req, res) => {
  try {
    const { name, login, type, pass } = req.body || {};
    if (typeof name !== 'string' || typeof login !== 'string' || typeof pass !== 'string' || !name.trim() || !login || pass.length < 6)
      return res.status(400).json({ error: 'Заполните все поля (пароль от 6 символов)' });
    const count = await query('SELECT COUNT(*) AS total FROM users');
    const role = Number(count.rows[0].total) === 0 ? 'admin' : 'customer';
    const hash = await bcrypt.hash(pass, 10);
    const result = await query(
      'INSERT INTO users (name, login, type, pass_hash, role) VALUES ($1,$2,$3,$4,$5) RETURNING id, name, login, role',
      [name.trim(), login, type || null, hash, role]
    );
    const user = result.rows[0];
    res.status(201).json({ ...user, token: createSession(user) });
  } catch (e) {
    if (e.code === '23505' || e.code === 'ERR_SQLITE_CONSTRAINT_UNIQUE')
      return res.status(400).json({ error: 'Этот номер/e-mail уже зарегистрирован' });
    console.error(e);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// Вход возвращает краткоживущий токен для защищённых API-запросов.
app.post('/api/login', async (req, res) => {
  try {
    const { login, pass } = req.body || {};
    if (typeof login !== 'string' || typeof pass !== 'string')
      return res.status(400).json({ error: 'Введите логин и пароль' });
    const result = await query('SELECT id, name, login, pass_hash, role FROM users WHERE login = $1', [login]);
    const stored = result.rows[0];
    if (!stored || !(await bcrypt.compare(pass, stored.pass_hash)))
      return res.status(400).json({ error: 'Неверный номер/e-mail или пароль' });
    const user = { id: stored.id, name: stored.name, login: stored.login, role: stored.role };
    res.json({ ...user, token: createSession(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

app.get('/api/me', requireAuth, (req, res) => res.json(req.user));

// READ: каталог можно просматривать без прав администратора.
app.get('/api/products', async (req, res) => {
  try {
    const result = await query(`SELECT ${PRODUCT_COLUMNS} FROM products ORDER BY id`);
    res.json(result.rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Не удалось загрузить каталог' });
  }
});

// CREATE: новый товар добавляет только администратор.
app.post('/api/products', requireAuth, requireAdmin, async (req, res) => {
  const parsed = parseProduct(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  try {
    const p = parsed.value;
    const result = await query(
      `INSERT INTO products (cat, type, brand, photo, name, name_kk, name_en, price, old_price, rating, reviews)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING ${PRODUCT_COLUMNS}`,
      [p.cat, p.type, p.brand, p.photo, p.name, p.name_kk, p.name_en, p.price, p.old, p.rating, p.reviews]
    );
    res.status(201).json(result.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Не удалось добавить товар' });
  }
});

// UPDATE: администратор изменяет существующий товар.
app.put('/api/products/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Неверный ID товара' });
  const parsed = parseProduct(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  try {
    const p = parsed.value;
    const result = await query(
      `UPDATE products SET cat=$1, type=$2, brand=$3, photo=$4, name=$5, name_kk=$6, name_en=$7, price=$8,
       old_price=$9, rating=$10, reviews=$11 WHERE id=$12 RETURNING ${PRODUCT_COLUMNS}`,
      [p.cat, p.type, p.brand, p.photo, p.name, p.name_kk, p.name_en, p.price, p.old, p.rating, p.reviews, id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Товар не найден' });
    res.json(result.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Не удалось изменить товар' });
  }
});

// DELETE: администратор удаляет товар из каталога.
app.delete('/api/products/:id', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Неверный ID товара' });
  try {
    const result = await query('DELETE FROM products WHERE id=$1 RETURNING id', [id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Товар не найден' });
    res.json({ ok: true, id: result.rows[0].id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Не удалось удалить товар' });
  }
});

initDb()
  .then(() => promoteFirstUserIfNoAdmin())
  .then(() => seedProductsIfEmpty())
  .then(() => translateSeedProducts())
  .then(() => app.listen(3000, () => console.log('Сайт: http://localhost:3000')))
  .catch(e => {
    console.error('Не удалось подготовить базу данных:', e.message);
    process.exit(1);
  });
