-- ============================================================================
-- TechShop: Нормализованная схема базы данных PostgreSQL (3НФ)
-- Таблицы: categories, brands, users, products, orders, order_items,
--          favorites, reviews
-- Представления (VIEW), индексы (INDEX), триггеры (TRIGGER) и функции (PL/pgSQL)
-- ============================================================================

-- 1. Справочник категорий товаров
CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  name_kk TEXT NOT NULL,
  name_en TEXT NOT NULL,
  type TEXT UNIQUE NOT NULL
);

-- 2. Справочник брендов
CREATE TABLE IF NOT EXISTS brands (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Global'
);

-- 3. Пользователи системы и сессии
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  login TEXT UNIQUE NOT NULL,
  type TEXT CHECK (type IS NULL OR type IN ('phone', 'email')),
  pass_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check') THEN
    ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('customer', 'admin'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- 4. Каталог товаров (связан с categories и brands внешними ключами)
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  photo TEXT,
  name TEXT NOT NULL,
  name_kk TEXT,
  name_en TEXT,
  description TEXT NOT NULL DEFAULT '',
  description_kk TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price > 0),
  old_price INTEGER CHECK (old_price IS NULL OR old_price >= price),
  stock INTEGER NOT NULL DEFAULT 25 CHECK (stock >= 0),
  rating NUMERIC(3, 2) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  reviews INTEGER NOT NULL DEFAULT 0 CHECK (reviews >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE products ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS description_kk TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS description_en TEXT NOT NULL DEFAULT '';

-- Гарантируем наличие внешних ключей у products даже после миграции старой схемы
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_category_id_fkey') THEN
    ALTER TABLE products
      ADD CONSTRAINT products_category_id_fkey
      FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_brand_id_fkey') THEN
    ALTER TABLE products
      ADD CONSTRAINT products_brand_id_fkey
      FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END $$;

-- 5. Заказы покупателей (1:N от users)
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'paid', 'shipped', 'delivered', 'cancelled')),
  total_price INTEGER NOT NULL DEFAULT 0 CHECK (total_price >= 0),
  shipping_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Позиции заказа (связь M:N между orders и products)
CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price INTEGER NOT NULL CHECK (unit_price > 0),
  UNIQUE (order_id, product_id)
);

-- 7. Избранные товары пользователей (составной первичный ключ, M:N)
CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

-- 8. Отзывы пользователей о товарах (уникальный отзыв на пару user + product)
CREATE TABLE IF NOT EXISTS reviews (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL CHECK (char_length(trim(comment)) >= 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

-- ============================================================================
-- Индексы для ускорения JOIN, фильтрации и сортировки
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_price ON products(price);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id, created_at DESC);

-- ============================================================================
-- Триггерная функция 1: автоматический пересчёт рейтинга и числа отзывов товара
-- ============================================================================
CREATE OR REPLACE FUNCTION sync_product_review_stats()
RETURNS TRIGGER AS $$
DECLARE
  target_product_id INTEGER;
BEGIN
  target_product_id := COALESCE(NEW.product_id, OLD.product_id);

  UPDATE products p
  SET
    rating = COALESCE((
      SELECT ROUND(AVG(r.rating)::numeric, 2)
      FROM reviews r
      WHERE r.product_id = target_product_id
    ), 0),
    reviews = (
      SELECT COUNT(*)
      FROM reviews r
      WHERE r.product_id = target_product_id
    )
  WHERE p.id = target_product_id;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_reviews_sync_product ON reviews;
CREATE TRIGGER trg_reviews_sync_product
AFTER INSERT OR UPDATE OR DELETE ON reviews
FOR EACH ROW
EXECUTE FUNCTION sync_product_review_stats();

-- ============================================================================
-- Триггерная функция 2: автоматический пересчёт итоговой суммы заказа
-- ============================================================================
CREATE OR REPLACE FUNCTION recalc_order_total()
RETURNS TRIGGER AS $$
DECLARE
  target_order_id INTEGER;
BEGIN
  target_order_id := COALESCE(NEW.order_id, OLD.order_id);

  UPDATE orders o
  SET total_price = COALESCE((
    SELECT SUM(oi.qty * oi.unit_price)
    FROM order_items oi
    WHERE oi.order_id = target_order_id
  ), 0)
  WHERE o.id = target_order_id;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_order_items_sync_total ON order_items;
CREATE TRIGGER trg_order_items_sync_total
AFTER INSERT OR UPDATE OR DELETE ON order_items
FOR EACH ROW
EXECUTE FUNCTION recalc_order_total();

-- ============================================================================
-- Представления (VIEW) для каталога и аналитических отчётов
-- ============================================================================

-- 1. Полный каталог с категорией, брендом и процентом скидки
CREATE OR REPLACE VIEW v_catalog_full AS
SELECT
  p.id,
  c.name AS cat,
  c.name_kk AS cat_kk,
  c.name_en AS cat_en,
  c.type,
  b.slug AS brand,
  b.name AS brand_name,
  b.country AS brand_country,
  p.photo,
  p.name,
  p.name_kk,
  p.name_en,
  p.price,
  p.old_price AS old,
  CASE
    WHEN p.old_price IS NOT NULL AND p.old_price > p.price
    THEN ROUND(((p.old_price - p.price)::numeric / p.old_price) * 100)::integer
    ELSE 0
  END AS discount_percent,
  p.stock,
  p.rating::double precision AS rating,
  p.reviews,
  p.created_at,
  p.description,
  p.description_kk,
  p.description_en
FROM products p
JOIN categories c ON c.id = p.category_id
JOIN brands b ON b.id = p.brand_id;

-- 2. Сводная статистика по категориям (LEFT JOIN + GROUP BY + агрегаты)
CREATE OR REPLACE VIEW v_category_stats AS
SELECT
  c.id AS category_id,
  c.name AS category_name,
  COUNT(DISTINCT p.id)::integer AS product_count,
  COALESCE(ROUND(AVG(p.price)), 0)::integer AS avg_price,
  COALESCE(MIN(p.price), 0)::integer AS min_price,
  COALESCE(MAX(p.price), 0)::integer AS max_price,
  COALESCE(SUM(p.stock), 0)::integer AS total_stock,
  COALESCE(SUM(oi.qty), 0)::integer AS units_sold,
  COALESCE(SUM(oi.qty * oi.unit_price), 0)::bigint AS revenue
FROM categories c
LEFT JOIN products p ON p.category_id = c.id
LEFT JOIN order_items oi ON oi.product_id = p.id
LEFT JOIN orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
GROUP BY c.id, c.name
ORDER BY revenue DESC, product_count DESC;

-- 3. Сводка заказов с покупателями (JOIN 3 таблиц)
CREATE OR REPLACE VIEW v_order_summary AS
SELECT
  o.id AS order_id,
  u.id AS user_id,
  u.name AS customer_name,
  u.login AS customer_login,
  o.status,
  o.total_price,
  o.shipping_address,
  COUNT(oi.id)::integer AS distinct_items,
  COALESCE(SUM(oi.qty), 0)::integer AS total_qty,
  o.created_at
FROM orders o
JOIN users u ON u.id = o.user_id
LEFT JOIN order_items oi ON oi.order_id = o.id
GROUP BY o.id, u.id, u.name, u.login, o.status, o.total_price, o.shipping_address, o.created_at
ORDER BY o.created_at DESC;

-- 4. Рейтинг товаров по продажам с оконной функцией DENSE_RANK
CREATE OR REPLACE VIEW v_top_products AS
SELECT
  p.id AS product_id,
  p.name AS product_name,
  c.name AS category_name,
  b.name AS brand_name,
  p.price,
  p.stock,
  p.rating::double precision AS rating,
  COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN oi.qty ELSE 0 END), 0)::integer AS units_sold,
  COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN oi.qty * oi.unit_price ELSE 0 END), 0)::bigint AS revenue,
  DENSE_RANK() OVER (
    ORDER BY COALESCE(SUM(CASE WHEN o.status <> 'cancelled' THEN oi.qty ELSE 0 END), 0) DESC,
             p.rating DESC,
             p.id ASC
  )::integer AS sales_rank
FROM products p
JOIN categories c ON c.id = p.category_id
JOIN brands b ON b.id = p.brand_id
LEFT JOIN order_items oi ON oi.product_id = p.id
LEFT JOIN orders o ON o.id = oi.order_id
GROUP BY p.id, p.name, c.name, b.name, p.price, p.stock, p.rating;
