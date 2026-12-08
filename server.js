require('dotenv').config();

const express = require('express');
const bcrypt = require('bcryptjs');
const { randomBytes, createHash } = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const registerApiRoutes = require('./routes/api');

const SESSION_TTL = 8 * 60 * 60 * 1000;
const UPLOAD_DIR = path.join(__dirname, 'public', 'uploads');
const REQUIRE_PURCHASE_FOR_REVIEW = process.env.TECHSHOP_REVIEWS_REQUIRE_PURCHASE !== 'false';

const CATEGORIES_SEED = [
  { name: 'Смартфоны', name_kk: 'Смартфондар', name_en: 'Smartphones', type: 'phone' },
  { name: 'Ноутбуки', name_kk: 'Ноутбуктер', name_en: 'Laptops', type: 'laptop' },
  { name: 'Телевизоры', name_kk: 'Теледидарлар', name_en: 'TVs', type: 'tv' },
  { name: 'Бытовая техника', name_kk: 'Тұрмыстық техника', name_en: 'Home appliances', type: 'washer' },
  { name: 'Наушники', name_kk: 'Құлаққаптар', name_en: 'Headphones', type: 'headphones' },
  { name: 'Игры', name_kk: 'Ойындар', name_en: 'Games', type: 'gamepad' }
];

const BRANDS_SEED = [
  { slug: 'apple', name: 'Apple', country: 'USA' },
  { slug: 'samsung', name: 'Samsung', country: 'South Korea' },
  { slug: 'sony', name: 'Sony', country: 'Japan' },
  { slug: 'lg', name: 'LG', country: 'South Korea' },
  { slug: 'xiaomi', name: 'Xiaomi', country: 'China' },
  { slug: 'asus', name: 'ASUS', country: 'Taiwan' },
  { slug: 'bosch', name: 'Bosch', country: 'Germany' },
  { slug: 'playstation', name: 'PlayStation', country: 'Japan' }
];

const createDatabase = require('./db/database');
const database = createDatabase({
  categoriesSeed: CATEGORIES_SEED,
  brandsSeed: BRANDS_SEED,
  sqlitePath: process.env.TECHSHOP_SQLITE_PATH || path.join(__dirname, 'techshop.sqlite'),
  projectDir: __dirname
});
const { pool, query, withTransaction, initDb, isSqlite } = database;

const PRODUCT_CATEGORIES = CATEGORIES_SEED.map((c) => c.name);
const PRODUCT_TYPES = CATEGORIES_SEED.map((c) => c.type);
const CATEGORY_TYPES = Object.fromEntries(CATEGORIES_SEED.map((c) => [c.name, c.type]));
const PRODUCT_BRANDS = BRANDS_SEED.map((b) => b.slug);
const ORDER_STATUSES = ['new', 'paid', 'shipped', 'delivered', 'cancelled'];
const ADDITIONAL_SEED_PRODUCTS = require('./db/additional-products');
const PRODUCT_IMAGE_MAP = require('./db/product-images');

const SEED_PRODUCTS = [
  {
    cat: 'Смартфоны',
    type: 'phone',
    brand: 'apple',
    photo: 'IPhone 17 Pro Max (cropped).jpg',
    name: 'Apple iPhone 17 Pro Max 1 ТБ',
    name_kk: 'Apple iPhone 17 Pro Max 1 ТБ',
    name_en: 'Apple iPhone 17 Pro Max 1 TB',
    price: 899990,
    old: 999990,
    stock: 18,
    rating: 5.0,
    reviews: 12
  },
  {
    cat: 'Игры',
    type: 'gamepad',
    brand: 'playstation',
    photo: 'DualSense Edge Controller.jpg',
    name: 'Беспроводной контроллер DualSense Edge (PS5)',
    name_kk: 'PS5 үшін DualSense Edge сымсыз контроллері',
    name_en: 'DualSense Edge Wireless Controller for PS5',
    price: 129990,
    old: null,
    stock: 34,
    rating: 4.9,
    reviews: 86
  },
  {
    cat: 'Ноутбуки',
    type: 'laptop',
    brand: 'asus',
    photo: 'Ordinateur portable asus.jpg',
    name: 'ASUS ROG Strix SCAR 18" i9 / 64 ГБ / 4 ТБ RTX 4090',
    name_kk: 'ASUS ROG Strix SCAR 18" i9 / 64 ГБ / 4 ТБ RTX 4090',
    name_en: 'ASUS ROG Strix SCAR 18" i9 / 64 GB / 4 TB RTX 4090',
    price: 1849990,
    old: 1999990,
    stock: 9,
    rating: 4.9,
    reviews: 22
  },
  {
    cat: 'Смартфоны',
    type: 'phone',
    brand: 'samsung',
    photo: 'Samsung Galaxy Z Fold 6.jpg',
    name: 'Samsung Galaxy Z Fold 6 512 ГБ, серый',
    name_kk: 'Samsung Galaxy Z Fold 6 512 ГБ, сұр',
    name_en: 'Samsung Galaxy Z Fold 6 512 GB, gray',
    price: 679990,
    old: null,
    stock: 15,
    rating: 4.8,
    reviews: 31
  },
  {
    cat: 'Телевизоры',
    type: 'tv',
    brand: 'lg',
    photo: 'LG 4K Curved OLED TV (15021278560).jpg',
    name: 'LG OLED evo 65" 4K Smart TV',
    name_kk: 'LG OLED evo 65" 4K Smart теледидары',
    name_en: 'LG OLED evo 65" 4K Smart TV',
    price: 749990,
    old: 889990,
    stock: 11,
    rating: 4.9,
    reviews: 97
  },
  {
    cat: 'Наушники',
    type: 'headphones',
    brand: 'sony',
    photo: 'Sony-WH-1000XM3-kabellose-Bluetooth-Noise-Cancelling-Kopfhoerer.4.jpg',
    name: 'Sony WH-1000XM6 беспроводные с шумоподавлением',
    name_kk: 'Sony WH-1000XM6 шуды басатын сымсыз құлаққаптары',
    name_en: 'Sony WH-1000XM6 Wireless Noise-Canceling Headphones',
    price: 169990,
    old: null,
    stock: 40,
    rating: 5.0,
    reviews: 42
  },
  {
    cat: 'Бытовая техника',
    type: 'washer',
    brand: 'bosch',
    photo: 'Lavatrice_Bosch.JPG',
    name: 'Стиральная машина Bosch Serie 6 9 кг',
    name_kk: 'Bosch Serie 6 9 кг кір жуғыш машинасы',
    name_en: 'Bosch Serie 6 9 kg Washing Machine',
    price: 459990,
    old: 499990,
    stock: 14,
    rating: 4.7,
    reviews: 15
  },
  {
    cat: 'Смартфоны',
    type: 'phone',
    brand: 'xiaomi',
    photo: 'Xiaomi_15_Ultra.jpg',
    name: 'Xiaomi 15 Ultra 16/512 ГБ, чёрный',
    name_kk: 'Xiaomi 15 Ultra 16/512 ГБ, қара',
    name_en: 'Xiaomi 15 Ultra 16/512 GB, black',
    price: 499990,
    old: null,
    stock: 27,
    rating: 4.7,
    reviews: 65
  },
  ...ADDITIONAL_SEED_PRODUCTS
];

const SEED_PHOTO_ALIASES = {
  'ASUS ROG Strix SCAR 18" i9 / 64 GB / 4 TB RTX 4090':
    PRODUCT_IMAGE_MAP['ASUS ROG Strix SCAR 18 i9 RTX 4090'],
  'Samsung Galaxy Z Fold 6 512 GB, gray': PRODUCT_IMAGE_MAP['Samsung Galaxy Z Fold 6 512 GB gray'],
  'LG OLED evo 65" 4K Smart TV': PRODUCT_IMAGE_MAP['LG OLED evo 65 inch 4K Smart TV'],
  'Xiaomi 15 Ultra 16/512 GB, black': PRODUCT_IMAGE_MAP['Xiaomi 15 Ultra 16 512 GB black']
};

for (const product of SEED_PRODUCTS) {
  product.photo = PRODUCT_IMAGE_MAP[product.name_en] || SEED_PHOTO_ALIASES[product.name_en] || product.photo;
}

const SEED_DESCRIPTIONS = {
  'Apple iPhone 17 Pro Max 1 ТБ': {
    ru: 'Смартфон Apple iPhone 17 Pro Max с накопителем 1 ТБ.',
    kk: '1 ТБ жады бар Apple iPhone 17 Pro Max смартфоны.',
    en: 'Apple iPhone 17 Pro Max smartphone with 1 TB of storage.'
  },
  'Беспроводной контроллер DualSense Edge (PS5)': {
    ru: 'Беспроводной контроллер DualSense Edge для PlayStation 5.',
    kk: 'PlayStation 5 жүйесіне арналған DualSense Edge сымсыз контроллері.',
    en: 'DualSense Edge wireless controller for PlayStation 5.'
  },
  'ASUS ROG Strix SCAR 18" i9 / 64 ГБ / 4 ТБ RTX 4090': {
    ru: 'Игровой ноутбук ASUS ROG Strix SCAR с экраном 18 дюймов, процессором i9, 64 ГБ памяти, накопителем 4 ТБ и графикой RTX 4090.',
    kk: '18 дюймдік экраны, i9 процессоры, 64 ГБ жады, 4 ТБ жинақтауышы және RTX 4090 графикасы бар ASUS ROG Strix SCAR ойын ноутбугі.',
    en: 'ASUS ROG Strix SCAR gaming laptop with an 18-inch display, i9 processor, 64 GB of memory, 4 TB storage, and RTX 4090 graphics.'
  },
  'Samsung Galaxy Z Fold 6 512 ГБ, серый': {
    ru: 'Складной смартфон Samsung Galaxy Z Fold 6 с накопителем 512 ГБ в сером цвете.',
    kk: 'Сұр түсті, 512 ГБ жады бар Samsung Galaxy Z Fold 6 жиналмалы смартфоны.',
    en: 'Samsung Galaxy Z Fold 6 foldable smartphone with 512 GB of storage in gray.'
  },
  'LG OLED evo 65" 4K Smart TV': {
    ru: 'Смарт-телевизор LG OLED evo с экраном 65 дюймов и разрешением 4K.',
    kk: '65 дюймдік 4K экраны бар LG OLED evo смарт-теледидары.',
    en: 'LG OLED evo smart TV with a 65-inch 4K display.'
  },
  'Sony WH-1000XM6 беспроводные с шумоподавлением': {
    ru: 'Беспроводные наушники Sony WH-1000XM6 с шумоподавлением.',
    kk: 'Шуды басу мүмкіндігі бар Sony WH-1000XM6 сымсыз құлаққаптары.',
    en: 'Sony WH-1000XM6 wireless headphones with noise cancelling.'
  },
  'Стиральная машина Bosch Serie 6 9 кг': {
    ru: 'Стиральная машина Bosch Serie 6 с загрузкой до 9 кг.',
    kk: '9 кг-ға дейін жүктеуге арналған Bosch Serie 6 кір жуғыш машинасы.',
    en: 'Bosch Serie 6 washing machine with a capacity of up to 9 kg.'
  },
  'Xiaomi 15 Ultra 16/512 ГБ, чёрный': {
    ru: 'Смартфон Xiaomi 15 Ultra с 16 ГБ оперативной памяти и накопителем 512 ГБ в чёрном цвете.',
    kk: 'Қара түсті, 16 ГБ жедел жады және 512 ГБ жинақтауышы бар Xiaomi 15 Ultra смартфоны.',
    en: 'Xiaomi 15 Ultra smartphone with 16 GB of RAM and 512 GB of storage in black.'
  }
};

function seedDescription(product) {
  return (
    SEED_DESCRIPTIONS[product.name] || {
      ru: `${product.name}. Учебная карточка товара каталога TechShop.`,
      kk: `${product.name_kk}. TechShop каталогындағы оқу тауары.`,
      en: `${product.name_en}. Sample product listing in the TechShop catalog.`
    }
  );
}

const CATALOG_SELECT = `
  SELECT
    p.id, c.name AS cat, c.name_kk AS cat_kk, c.name_en AS cat_en, c.type, b.slug AS brand, b.name AS brand_name,
    p.photo, p.name, p.name_kk, p.name_en, p.description, p.description_kk, p.description_en, p.price, p.old_price AS old,
    CASE WHEN p.old_price IS NOT NULL AND p.old_price > p.price
      THEN ROUND(((p.old_price - p.price) * 100.0) / p.old_price)
      ELSE 0 END AS discount_percent,
    p.stock, CAST(p.rating AS DOUBLE PRECISION) AS rating, p.reviews
  FROM products p
  JOIN categories c ON c.id = p.category_id
  JOIN brands b ON b.id = p.brand_id
`;

async function seedProductsIfEmpty() {
  const result = await query('SELECT name FROM products');
  const existingNames = new Set(result.rows.map((row) => row.name));
  for (const p of SEED_PRODUCTS) {
    if (existingNames.has(p.name)) continue;
    const description = seedDescription(p);
    await query(
      `INSERT INTO products (category_id, brand_id, photo, name, name_kk, name_en, description, description_kk, description_en, price, old_price, stock, rating, reviews)
       VALUES (
         (SELECT id FROM categories WHERE name = $1),
         (SELECT id FROM brands WHERE slug = $2),
         $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
       )`,
      [
        p.cat,
        p.brand,
        p.photo,
        p.name,
        p.name_kk,
        p.name_en,
        description.ru,
        description.kk,
        description.en,
        p.price,
        p.old,
        p.stock,
        p.rating,
        p.reviews
      ]
    );
    existingNames.add(p.name);
  }
}

async function translateSeedProducts() {
  for (const product of SEED_PRODUCTS) {
    const description = seedDescription(product);
    await query(
      `UPDATE products SET
         name_kk=COALESCE(NULLIF(name_kk, ''), $1),
         name_en=COALESCE(NULLIF(name_en, ''), $2),
         description=COALESCE(NULLIF(description, ''), $3),
         description_kk=COALESCE(NULLIF(description_kk, ''), $4),
         description_en=COALESCE(NULLIF(description_en, ''), $5),
         photo=CASE
           WHEN photo IS NULL OR photo = '' OR (photo NOT LIKE '/uploads/%' AND photo NOT LIKE '/products/%') THEN $6
           ELSE photo
         END
       WHERE name=$7`,
      [
        product.name_kk,
        product.name_en,
        description.ru,
        description.kk,
        description.en,
        PRODUCT_IMAGE_MAP[product.name_en] || SEED_PHOTO_ALIASES[product.name_en] || product.photo,
        product.name
      ]
    );
  }
}

async function promoteConfiguredAdmin() {
  const login = normalizeLogin(process.env.TECHSHOP_ADMIN_LOGIN || '');
  if (!login) return;
  await query('UPDATE users SET role = $1 WHERE login = $2', ['admin', login]);
}

const app = express();
const configureSecurity = require('./middleware/security');
const authRateLimit = configureSecurity(app);
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const productPhotoUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, callback) => {
      const extension = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[file.mimetype];
      callback(null, `${Date.now()}-${randomBytes(8).toString('hex')}${extension}`);
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const accepted = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    callback(accepted ? null : new Error('Загрузите изображение JPG, PNG или WebP'), accepted);
  }
});

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function readBearerToken(req) {
  return (req.get('authorization') || '').match(/^Bearer\s+([a-f0-9]{64})$/i)?.[1] || null;
}

async function createSession(user) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL).toISOString();
  await query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    hashToken(token),
    user.id,
    expiresAt
  ]);
  return token;
}

async function requireAuth(req, res, next) {
  const token = readBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Войдите в аккаунт заново' });
  }
  try {
    const tokenHash = hashToken(token);
    const result = await query(
      `SELECT u.id, u.name, u.login, u.role, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1`,
      [tokenHash]
    );
    const session = result.rows[0];
    if (!session || Date.parse(session.expires_at) <= Date.now()) {
      await query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
      return res.status(401).json({ error: 'Аккаунт не найден' });
    }
    req.user = { id: session.id, name: session.name, login: session.login, role: session.role };
    req.authTokenHash = tokenHash;
    return next();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Доступ разрешён только администратору' });
  }
  next();
}

app.post(
  '/api/uploads/products',
  requireAuth,
  requireAdmin,
  productPhotoUpload.single('photo'),
  (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Выберите файл изображения' });
    res.status(201).json({ url: `/uploads/${req.file.filename}` });
  }
);

function parsePositiveId(raw) {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id >= 1 ? id : null;
}

function normalizeLogin(raw) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || value.length > 254) return null;
  if (value.includes('@')) {
    return /^[^\s@]{1,64}@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value) ? value.toLowerCase() : null;
  }
  const phone = value.replace(/[\s().-]/g, '');
  return /^\+?\d{10,15}$/.test(phone) ? phone : null;
}

function parseProduct(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Передайте данные товара' };
  }
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const nameKk = typeof input.name_kk === 'string' ? input.name_kk.trim() : '';
  const nameEn = typeof input.name_en === 'string' ? input.name_en.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const descriptionKk = typeof input.description_kk === 'string' ? input.description_kk.trim() : '';
  const descriptionEn = typeof input.description_en === 'string' ? input.description_en.trim() : '';
  const photo =
    input.photo == null || input.photo === ''
      ? null
      : typeof input.photo === 'string'
        ? input.photo.trim()
        : undefined;
  const price = Number(input.price);
  const old = input.old == null || input.old === '' ? null : Number(input.old);
  const stock = input.stock == null || input.stock === '' ? 25 : Number(input.stock);
  const rating = Number(input.rating ?? 0);
  const reviews = Number(input.reviews ?? 0);

  if (!name || name.length > 200) return { error: 'Укажите название товара (до 200 символов)' };
  if (!nameKk || !nameEn) return { error: 'Укажите названия на казахском и английском языках' };
  if (nameKk.length > 200 || nameEn.length > 200)
    return { error: 'Переведённые названия: максимум 200 символов' };
  if ([description, descriptionKk, descriptionEn].some((value) => value.length > 5000))
    return { error: 'Описание товара не должно превышать 5000 символов' };
  if (!PRODUCT_CATEGORIES.includes(input.cat)) return { error: 'Выберите категорию из списка' };
  if (!PRODUCT_TYPES.includes(input.type)) return { error: 'Выберите тип товара из списка' };
  if (CATEGORY_TYPES[input.cat] !== input.type) return { error: 'Тип товара не соответствует категории' };
  if (!PRODUCT_BRANDS.includes(input.brand)) return { error: 'Выберите бренд из списка' };
  if (photo === undefined || (photo && photo.length > 200))
    return { error: 'Ссылка на фото слишком длинная или имеет неверный формат' };
  if (!Number.isSafeInteger(price) || price < 1)
    return { error: 'Цена должна быть целым числом больше нуля' };
  if (old !== null && (!Number.isSafeInteger(old) || old < price))
    return { error: 'Старая цена должна быть не меньше текущей' };
  if (!Number.isSafeInteger(stock) || stock < 0)
    return { error: 'Остаток на складе не может быть отрицательным' };
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) return { error: 'Рейтинг должен быть от 0 до 5' };
  if (!Number.isSafeInteger(reviews) || reviews < 0)
    return { error: 'Число отзывов не может быть отрицательным' };

  return {
    value: {
      name,
      name_kk: nameKk,
      name_en: nameEn,
      description,
      description_kk: descriptionKk,
      description_en: descriptionEn,
      cat: input.cat,
      brand: input.brand,
      photo,
      price,
      old,
      stock,
      rating,
      reviews
    }
  };
}

async function fetchProductById(id) {
  const sql = !isSqlite()
    ? 'SELECT id, cat, type, brand, brand_name, photo, name, name_kk, name_en, description, description_kk, description_en, price, old, discount_percent, stock, rating, reviews FROM v_catalog_full WHERE id = $1'
    : `${CATALOG_SELECT} WHERE p.id = $1`;
  const res = await query(sql, [id]);
  return res.rows[0] || null;
}

registerApiRoutes({
  app,
  query,
  withTransaction,
  pool,
  isSqlite,
  authRateLimit,
  normalizeLogin,
  bcrypt,
  createSession,
  requireAuth,
  requireAdmin,
  parsePositiveId,
  parseProduct,
  CATALOG_SELECT,
  fetchProductById,
  REQUIRE_PURCHASE_FOR_REVIEW,
  ORDER_STATUSES
});

app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Маршрут API не найден' });
  return next();
});

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
  const badJson = error.type === 'entity.parse.failed';
  const status = tooLarge
    ? 413
    : badJson
      ? 400
      : error instanceof multer.MulterError || error.message?.startsWith('Загрузите изображение')
        ? 400
        : 500;
  if (status === 500) console.error(error);
  return res.status(status).json({
    error: tooLarge
      ? 'Размер изображения не должен превышать 5 МБ'
      : badJson
        ? 'Некорректный JSON в запросе'
        : status === 400
          ? error.message
          : 'Ошибка сервера'
  });
});

let initialized = false;
async function initialize() {
  if (initialized) return;
  await initDb();
  await promoteConfiguredAdmin();
  await seedProductsIfEmpty();
  await translateSeedProducts();
  await query('DELETE FROM sessions WHERE expires_at < $1', [new Date().toISOString()]);
  initialized = true;
}

async function startServer(port = Number(process.env.PORT || 3000)) {
  await initialize();
  return app.listen(port, () => console.log(`Сайт: http://localhost:${port}`));
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Не удалось подготовить базу данных:', error.message);
    process.exit(1);
  });
}

module.exports = { app, initialize, startServer, query, withTransaction, close: database.close };
