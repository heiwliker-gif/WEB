# TechShop — шпаргалка к запуску и защите

sudo apt-get update && sudo apt-get install -y postgresql-client

PGPASSWORD="$TECHSHOP_DB_PASSWORD" psql -h "$TECHSHOP_DB_HOST" -U "$TECHSHOP_DB_USER" -d "$TECHSHOP_DB_NAME"

## Коротко о проекте

TechShop — учебный интернет-магазин электроники. Проект показывает каталог, поиск, регистрацию и вход, избранное, оформление заказов, отзывы и CRUD-панель администратора. Онлайн-оплата не подключена.

## Запуск на другом компьютере

Нужны Node.js 22.5 или новее и работающий PostgreSQL. pgAdmin можно использовать для управления базой; для работы сайта он не обязателен.

```powershell
git clone https://github.com/heiwliker-gif/WEB.git
cd WEB
npm install
Copy-Item .env.example .env
```

В SQL Shell (psql) подключись к базе `postgres` и создай базу проекта:

```text
psql -U postgres -h localhost -p 5432 -d postgres
```

Затем выполни:

```sql
CREATE DATABASE techshop;
```

В psql выйди командой `\q`. В `.env` укажи пароль пользователя PostgreSQL `postgres` и логин администратора:

```env
TECHSHOP_DB_HOST=localhost
TECHSHOP_DB_PORT=5432
TECHSHOP_DB_NAME=techshop
TECHSHOP_DB_USER=postgres
TECHSHOP_DB_PASSWORD=ТВОЙ_ПАРОЛЬ
TECHSHOP_ADMIN_LOGIN=admin@example.com
```

Не загружай `.env` в GitHub. Запусти приложение:

```powershell
npm start
```

Открой `http://localhost:3000`. При первом старте сервер создаёт таблицы, представления и триггеры, затем загружает 60 демонстрационных товаров. Чтобы получить права администратора, зарегистрируйся с логином, указанным в `TECHSHOP_ADMIN_LOGIN`.

## Запуск в GitHub Codespaces

Открой репозиторий GitHub, нажми **Code → Codespaces → Create codespace on main**. Конфигурация `.devcontainer/` автоматически установит зависимости и запустит PostgreSQL рядом с приложением. В терминале Codespaces выполни:

```sh
npm start
```

Открой уведомление **Open in Browser** или перейди на вкладку **Ports** и нажми порт `3000`. В Codespaces `.env` не нужен. Пароль в Compose предназначен только для изолированной учебной базы, не используй его для публикации реального сайта.

## Архитектура

```mermaid
flowchart LR
  User[Пользователь] --> Browser[Браузер: HTML, CSS, JavaScript]
  Browser -->|REST API, JSON| Express[Node.js + Express]
  Express --> Routes[Маршруты и проверка прав]
  Routes --> PostgreSQL[(PostgreSQL)]
  Express --> Static[Страницы и фотографии]
```

1. Страницы в `public/` показывают каталог и отправляют запросы серверу.
2. `server.js` запускает Express, раздаёт статические файлы и инициализирует базу.
3. `routes/api.js` обрабатывает регистрацию, товары, отзывы, избранное и заказы.
4. `db/database.js` подключается к PostgreSQL и выполняет параметризованные запросы и транзакции.
5. `sql/schema.sql` описывает таблицы, связи, индексы, VIEW и триггеры.

## Структура данных

- `users`, `sessions` — пользователи и активные сессии.
- `categories`, `brands`, `products` — каталог товаров.
- `orders`, `order_items` — заказы и их состав.
- `favorites`, `reviews` — избранное и отзывы.

Категория и бренд связаны с товарами внешними ключами. Заказ связан с покупателем и строками заказа. Отзывы доступны после покупки по умолчанию.

## Как смотреть PostgreSQL через pgAdmin

Открой сервер PostgreSQL → **Databases → techshop → Schemas → public → Tables**. Нажми правой кнопкой на таблице и выбери просмотр данных. Для запросов открой **Query Tool**.

В Query Tool выполняются SQL-запросы. Команды psql, начинающиеся с `\`, например `\dt`, работают только в SQL Shell (psql), не в Query Tool.

## Команды psql

Подключение:

```powershell
psql -U postgres -h localhost -p 5432 -d techshop
```

Внутри psql:

```text
\conninfo       текущее подключение
\l              список баз данных
\dt             список таблиц
\dv             список представлений VIEW
\d+ products    структура таблицы товаров
\q              выход
```

## Полезные SQL-запросы

```sql
-- База и версия PostgreSQL
SELECT current_database(), version();

-- Количество товаров
SELECT count(*) AS products FROM products;

-- Товары с категориями и брендами
SELECT p.id, p.name, c.name AS category, b.name AS brand, p.price, p.stock
FROM products p
JOIN categories c ON c.id = p.category_id
JOIN brands b ON b.id = p.brand_id
ORDER BY p.id
LIMIT 10;

-- Аккаунты и роли; парольные хеши не выводим
SELECT id, name, login, role FROM users;

-- Последние заказы
SELECT id, user_id, status, total_price, created_at
FROM orders
ORDER BY created_at DESC;

-- Готовая статистика по категориям
SELECT * FROM v_category_stats;
```

## Что показать на защите

1. Каталог: поиск, категории и карточку товара.
2. Смену языка RU/KK/EN.
3. Регистрацию и вход покупателя.
4. Админ-панель: создание, изменение и удаление товара.
5. Заказ: сервер проверяет цену и остаток, затем сохраняет заказ транзакцией.
6. pgAdmin: таблицы и связи либо один SQL-запрос с `JOIN`.

## Короткий текст выступления

> TechShop — учебный интернет-магазин электроники на Node.js и Express. Интерфейс написан на HTML, CSS и JavaScript. Данные хранятся в PostgreSQL. Сайт поддерживает русский, казахский и английский языки. Покупатель может искать товары, добавлять их в избранное, оформлять учебный заказ и оставлять отзыв после покупки. Администратор управляет каталогом через CRUD-панель. Сервер проверяет роли и остатки, получает цену из базы и создаёт заказ в транзакции. Онлайн-оплата не подключена.

## Вопросы преподавателя

**Что означает CRUD?** Создать, прочитать, изменить и удалить запись.

**Зачем нужен bcrypt?** Он сохраняет пароль как вычислительно дорогой хеш, а не открытым текстом.

**Как защищены SQL-запросы?** Значения передаются параметрами отдельно от SQL-команды.

**Как создаётся администратор?** Логин задаётся в `TECHSHOP_ADMIN_LOGIN`; сервер назначает этому аккаунту роль `admin`.

**Зачем нужна транзакция заказа?** Она связывает заказ, его строки и уменьшение остатков. При ошибке изменения откатываются.

**Для чего нужен JOIN?** Чтобы получить связанные данные из нескольких таблиц, например товар вместе с категорией и брендом.

**Что такое VIEW?** Сохранённый запрос. Например, `v_catalog_full` собирает данные каталога, а `v_order_summary` показывает сводку заказа.

**Зачем нужны триггеры?** Они автоматически пересчитывают сумму заказа и рейтинг с количеством отзывов.

**Корзина привязана к аккаунту?** Сейчас корзина хранится в `localStorage` браузера и общая для его аккаунтов. Заказы и избранное хранятся по пользователям.

**Оплата настоящая?** Нет, платёжный сервис не подключён; оформление заказа учебное.

Проверки перед демонстрацией:

```sh
npm test
npm run lint
npm run check:locales
```
