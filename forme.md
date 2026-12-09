показывает уже купленные товары

Пошаговая инструкция

Открой новый терминал в Codespace и вводи по порядку.

1. Подключись к базе (одной командой):

sh
PGPASSWORD="$TECHSHOP_DB_PASSWORD" psql -h "$TECHSHOP_DB_HOST" -U "$TECHSHOP_DB_USER" -d "$TECHSHOP_DB_NAME"

.

sudo apt-get update && sudo apt-get install -y postgresql-client

Появится приглашение techshop=#. Предупреждение про версии 15 и 19 игнорируй.

2. Отключи пейджер:

text
\pset pager off

3. Проверь, что база живая:

sql
SELECT current_database(), version();

4. Покажи таблицы и представления (команды с \ без ;):

text
\dt
\dv

5. Посчитай товары (должно быть 60):

sql
SELECT count(*) AS products FROM products;

6. Выведи список всех товаров:

sql
SELECT p.id, p.name, c.name AS category, b.name AS brand, p.price, p.stock
FROM products p
JOIN categories c ON c.id = p.category_id
JOIN brands b ON b.id = p.brand_id
ORDER BY p.id;git status
git add .
git commit -m "Описание изменений"
git push

7. Покажи статистику по категориям:

sql
SELECT * FROM v_category_stats;

8. Выход:

text
\q
Купленные товары

Сначала оформи на сайте хотя бы один заказ, иначе таблица будет пустой. Затем в psql выполни:

sql
SELECT o.id AS order_id, u.login, p.name, oi.qty,
       oi.unit_price, oi.qty * oi.unit_price AS line_total,
       o.status, o.created_at
FROM orders o
JOIN users u ON u.id = o.user_id
JOIN order_items oi ON oi.order_id = o.id
JOIN products p ON p.id = oi.product_id
ORDER BY o.id DESC;

Запрос показывает номер заказа, покупателя, товар, количество, цену, сумму по строке, статус и время.

Если нужна только сводка по заказам, используй готовое представление:

sql
SELECT * FROM v_order_summary;

Самые покупаемые товары показывает v_top_products:

sql
SELECT * FROM v_top_products;

Названия колонок в этих двух представлениях я не проверял, поэтому здесь SELECT *. Чтобы их увидеть, выполни \d v_order_summary.

После заказа v_category_stats тоже заполнится: units_sold и revenue перестанут быть нулями.