# TechShop

Учебный интернет-магазин электроники. Сервер работает на Node.js 22 и Express, интерфейс — статические страницы и vanilla JavaScript. Приложение использует PostgreSQL и завершает запуск с понятной ошибкой, если база данных недоступна.

## Запуск

Требуется Node.js 22.5 или новее.

```sh
npm install
```

Скопируйте `.env.example` в `.env` и укажите пароль PostgreSQL. Создайте базу данных `techshop` в pgAdmin или командой `CREATE DATABASE techshop;`. Пароль не задавайте в исходниках и не добавляйте `.env` в Git. При первом старте сервер создаст таблицы, VIEW, триггеры и демонстрационный каталог.

Для роли администратора задайте `TECHSHOP_ADMIN_LOGIN` и зарегистрируйте пользователя с таким логином. Настроенный ранее аккаунт с этим логином будет повышен до администратора при старте сервера. Первый зарегистрированный пользователь получает обычную роль покупателя.

```sh
npm start
```

Откройте `http://localhost:3000`. В Codespaces запустите `npm start` и откройте предложенный порт 3000.

### Запуск в GitHub Codespaces

Файлы `.devcontainer/devcontainer.json` и `.devcontainer/compose.yaml` автоматически поднимают Node.js и отдельную PostgreSQL-базу для Codespaces. Пароль там предназначен только для изолированной учебной базы разработки; для реальной публикации сайта используйте отдельные секреты.

1. Откройте [репозиторий TechShop](https://github.com/heiwliker-gif/WEB), нажмите **Code → Codespaces → Create codespace on main**.
2. Дождитесь создания контейнера и завершения `npm install`.
3. В терминале выполните `npm start`.
4. Нажмите **Open in Browser** в уведомлении или откройте вкладку **Ports** и перейдите на порт `3000`.

В Codespaces отдельный `.env` не требуется: параметры PostgreSQL задаёт конфигурация dev container. После изменения файлов dev container существующий Codespace нужно пересобрать либо создать новый.

## Возможности и страницы

- `/` — каталог, серверный поиск, фильтры, сортировка и страницы товаров.
- `/product.html?id=1` — подробности, остаток, отзывы и кнопка добавления в корзину.
- `/favorites.html` и `/orders.html` — избранное и история заказов текущего пользователя.
- `/checkout.html` — учебное оформление заказа с адресом доставки. Онлайн-оплата не подключена.
- `/about.html`, `/delivery.html`, `/contacts.html` — информационные страницы.
- `/admin.html` — CRUD каталога, заказы и SQL-аналитика для администратора.

Каталог автоматически дополняется 60 демонстрационными товарами в шести категориях. Для каждого демонстрационного товара подготовлено отдельное реалистичное фото, хранящееся в `public/products/`, поэтому изображения доступны без внешнего фотохостинга. Источники и лицензии указаны в [`docs/IMAGE_CREDITS.md`](docs/IMAGE_CREDITS.md). Для новых позиций без загруженной фотографии показываются встроенные иллюстрации; свои фотографии можно добавить через админ-панель.

Интерфейс переведён на русский, казахский и английский. Словари находятся в `public/locales/`, общий загрузчик — в `public/js/i18n.js`; недостающий перевод берётся из русского.

## Каталог и CRUD

CRUD товаров доступен только пользователю с ролью `admin`, которую сервер проверяет в защищённых API-маршрутах.

- **Create** — добавить товар в панели администратора.
- **Read** — просматривать каталог и карточку товара.
- **Update** — менять поля товара и остаток.
- **Delete** — удалить товар, если он не связан с заказом.

Фото загружаются в `public/uploads/`; поддерживаются JPG, PNG и WebP размером до 5 МБ. Корзина хранится в `localStorage`; сами заказы сохраняются в базе. Сервер берёт цену товара из базы и меняет остаток внутри транзакции.

Отзывы доступны после заказа товара, если `TECHSHOP_REVIEWS_REQUIRE_PURCHASE=true` (значение по умолчанию). Платёжного сервиса нет, деньги не списываются.

## Схема данных

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : has
  USERS ||--o{ ORDERS : places
  USERS ||--o{ FAVORITES : saves
  USERS ||--o{ REVIEWS : writes
  CATEGORIES ||--o{ PRODUCTS : groups
  BRANDS ||--o{ PRODUCTS : labels
  PRODUCTS ||--o{ FAVORITES : appears_in
  PRODUCTS ||--o{ REVIEWS : receives
  PRODUCTS ||--o{ ORDER_ITEMS : sold_as
  ORDERS ||--o{ ORDER_ITEMS : contains

  USERS {
    int id PK
    string login UK
    string name
    string pass_hash
    string role
  }
  SESSIONS {
    string token_hash PK
    int user_id FK
    datetime expires_at
  }
  CATEGORIES {
    int id PK
    string name UK
    string type UK
  }
  BRANDS {
    int id PK
    string slug UK
    string name
  }
  PRODUCTS {
    int id PK
    int category_id FK
    int brand_id FK
    int price
    int stock
    float rating
  }
  ORDERS {
    int id PK
    int user_id FK
    string status
    int total_price
  }
  ORDER_ITEMS {
    int id PK
    int order_id FK
    int product_id FK
    int qty
    int unit_price
  }
  FAVORITES {
    int user_id PK, FK
    int product_id PK, FK
  }
  REVIEWS {
    int id PK
    int user_id FK
    int product_id FK
    int rating
    string comment
  }
```

## API

Все ошибки API возвращаются в виде `{ "error": "..." }`. Закрытые маршруты принимают `Authorization: Bearer <token>`.

| Метод и маршрут                              | Доступ                   | Назначение                                              |
| -------------------------------------------- | ------------------------ | ------------------------------------------------------- |
| `POST /api/register`                         | публичный, лимит попыток | Регистрация                                             |
| `POST /api/login`                            | публичный, лимит попыток | Вход                                                    |
| `POST /api/logout`                           | пользователь             | Отзыв текущей сессии                                    |
| `GET /api/me`                                | пользователь             | Текущий аккаунт                                         |
| `GET /api/products`                          | публичный                | Каталог, поиск, фильтры и страницы                      |
| `POST /api/products`                         | администратор            | Создание товара                                         |
| `PUT /api/products/:id`                      | администратор            | Изменение товара                                        |
| `DELETE /api/products/:id`                   | администратор            | Удаление товара                                         |
| `POST /api/uploads/products`                 | администратор            | Загрузка фото товара                                    |
| `GET /api/favorites`                         | пользователь             | Список избранного                                       |
| `POST/DELETE /api/favorites/:productId`      | пользователь             | Добавление или удаление избранного                      |
| `GET /api/products/:id/reviews`              | публичный                | Отзывы товара                                           |
| `GET /api/products/:id/review-eligibility`   | пользователь             | Проверка права на отзыв                                 |
| `POST /api/products/:id/reviews`             | пользователь             | Создание или изменение отзыва                           |
| `DELETE /api/products/:id/reviews/:reviewId` | автор или администратор  | Удаление отзыва                                         |
| `GET /api/orders`                            | пользователь             | Только свои заказы; `all=1` — все заказы администратору |
| `POST /api/orders`                           | пользователь             | Создание заказа и резервирование остатков               |
| `PATCH /api/orders/:id/status`               | администратор            | Изменение статуса; отмена возвращает товар              |
| `GET /api/analytics`                         | администратор            | Структура и SQL-аналитика                               |

Параметры `GET /api/products`: `search`, `category`, `brand`, `minPrice`, `maxPrice`, `inStock=1`, `sort`, `page`, `pageSize` (максимум 48). Ответ содержит `{ items, total, page, pageSize, totalPages }`.

Пример поиска и фильтра:

```sh
curl "http://localhost:3000/api/products?search=Samsung&inStock=1&sort=price-asc&page=1&pageSize=12"
```

Пример заказа:

```sh
curl -X POST http://localhost:3000/api/orders \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"items":[{"productId":1,"qty":1}],"shippingAddress":"Алматы, улица Абая 10"}'
```

## Скриншоты и материалы лекции

Скриншоты пройденных тем хранятся в [`docs/lecture/README.md`](docs/lecture/README.md). Например:

![Параметризованные запросы](docs/lecture/03-parameterized-queries.jpg)

![Хеширование паролей](docs/lecture/02-password-hashing.jpg)

## Безопасность

- Пароль PostgreSQL читается только из окружения; пример переменных — в `.env.example`.
- Helmet включает CSP, совместимую с оставшимися inline-обработчиками. JSON-запросы ограничены 1 МБ.
- Вход и регистрация ограничены по частоте запросов.
- Пароли хешируются bcrypt; токены случайные, в базе хранятся только их SHA-256-хеши. Сессия истекает через 8 часов, `/api/logout` удаляет её.
- SQL-запросы используют параметры. Роль администратора проверяется на сервере.
- Заказ проверяет актуальную цену и наличие в транзакции; в PostgreSQL строка товара блокируется на время оформления.
- Входные поля регистрации, отзывов и адреса доставки ограничены по длине и формату.
- Пользователь получает только собственные заказы. Общий список доступен администратору.
- `.env`, `node_modules`, локальная база и загруженные фотографии не должны попадать в репозиторий.

## Проверки

```sh
npm test
npm run lint
npm run format:check
npm run check:locales
```

Тесты создают отдельную временную PostgreSQL-базу `techshop_test_*` и удаляют её после завершения. Учётной записи PostgreSQL, указанной в `.env`, требуется право `CREATEDB`.

## Структура

- `server.js` — запуск приложения и конфигурация.
- `routes/api.js` — HTTP-маршруты API.
- `db/database.js` — подключение к PostgreSQL, параметризованные запросы и транзакции.
- `middleware/security.js` — Helmet и ограничение попыток авторизации.
- `public/` — страницы, общие JS-модули, стили и переводы.
- `sql/schema.sql` — схема PostgreSQL, представления, индексы и триггеры.
- [`defense.md`](defense.md) — шпаргалка по запуску, архитектуре и PostgreSQL для защиты.
