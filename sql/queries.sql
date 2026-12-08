-- ============================================================================
-- TechShop: Набор SQL-запросов для демонстрации в pgAdmin Query Tool
-- Охватывает: JOIN, LEFT JOIN, GROUP BY, HAVING, подзапросы, CTE (WITH),
-- оконные функции, VIEW, транзакции и анализ плана (EXPLAIN ANALYZE).
-- ============================================================================

-- 1. INNER JOIN: полный каталог товаров с категориями и брендами
SELECT
  p.id,
  p.name,
  c.name AS category,
  b.name AS brand,
  b.country,
  p.price,
  p.stock,
  p.rating
FROM products p
INNER JOIN categories c ON c.id = p.category_id
INNER JOIN brands b ON b.id = p.brand_id
ORDER BY p.price DESC;

-- 2. LEFT JOIN + агрегация: все товары и количество их продаж (включая 0 продаж)
SELECT
  p.id,
  p.name,
  COALESCE(SUM(oi.qty), 0) AS total_sold,
  COALESCE(SUM(oi.qty * oi.unit_price), 0) AS total_revenue
FROM products p
LEFT JOIN order_items oi ON oi.product_id = p.id
LEFT JOIN orders o ON o.id = oi.order_id AND o.status <> 'cancelled'
GROUP BY p.id, p.name
ORDER BY total_sold DESC, p.id ASC;

-- 3. GROUP BY + HAVING: категории со средней ценой выше 400 000 ₸
SELECT
  c.name AS category,
  COUNT(p.id) AS products_cnt,
  ROUND(AVG(p.price)) AS avg_price,
  MIN(p.price) AS min_price,
  MAX(p.price) AS max_price
FROM categories c
JOIN products p ON p.category_id = c.id
GROUP BY c.id, c.name
HAVING AVG(p.price) > 400000
ORDER BY avg_price DESC;

-- 4. Подзапрос (Subquery): товары дороже средней цены по всему каталогу
SELECT
  p.id,
  p.name,
  p.price,
  (SELECT ROUND(AVG(price)) FROM products) AS catalog_avg_price
FROM products p
WHERE p.price > (SELECT AVG(price) FROM products)
ORDER BY p.price DESC;

-- 5. CTE (WITH) + оконная функция: доля каждого бренда в стоимости складских остатков
WITH brand_inventory AS (
  SELECT
    b.name AS brand_name,
    b.country,
    COUNT(p.id) AS sku_count,
    COALESCE(SUM(p.stock), 0) AS total_units,
    COALESCE(SUM(p.price::bigint * p.stock), 0) AS inventory_value
  FROM brands b
  LEFT JOIN products p ON p.brand_id = b.id
  GROUP BY b.id, b.name, b.country
)
SELECT
  brand_name,
  country,
  sku_count,
  total_units,
  inventory_value,
  ROUND(
    inventory_value * 100.0 / NULLIF(SUM(inventory_value) OVER (), 0),
    2
  ) AS share_percent,
  RANK() OVER (ORDER BY inventory_value DESC) AS value_rank
FROM brand_inventory
ORDER BY inventory_value DESC;

-- 6. Оконная функция с PARTITION BY: самый дорогой товар внутри каждой категории
SELECT *
FROM (
  SELECT
    c.name AS category,
    p.name AS product,
    p.price,
    ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY p.price DESC) AS rank_in_category
  FROM products p
  JOIN categories c ON c.id = p.category_id
) ranked
WHERE rank_in_category = 1
ORDER BY price DESC;

-- 7. Запросы к созданным представлениям (VIEW)
SELECT * FROM v_catalog_full;
SELECT * FROM v_category_stats;
SELECT * FROM v_order_summary;
SELECT * FROM v_top_products;

-- 8. Проверка активных покупателей (JOIN users + orders + HAVING)
SELECT
  u.id,
  u.name,
  u.login,
  COUNT(o.id) AS orders_count,
  COALESCE(SUM(o.total_price), 0) AS total_spent
FROM users u
JOIN orders o ON o.user_id = u.id
WHERE o.status <> 'cancelled'
GROUP BY u.id, u.name, u.login
HAVING COUNT(o.id) >= 1
ORDER BY total_spent DESC;

-- 9. Избранные товары пользователей (M:N через таблицу favorites)
SELECT
  u.name AS user_name,
  p.name AS product_name,
  p.price,
  f.created_at AS added_at
FROM favorites f
JOIN users u ON u.id = f.user_id
JOIN products p ON p.id = f.product_id
ORDER BY f.created_at DESC;

-- 10. План выполнения запроса с использованием индекса (EXPLAIN ANALYZE)
EXPLAIN ANALYZE
SELECT p.id, p.name, p.price
FROM products p
JOIN categories c ON c.id = p.category_id
WHERE c.type = 'phone' AND p.price >= 500000;
