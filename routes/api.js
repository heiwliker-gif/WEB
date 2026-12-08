module.exports = function registerApiRoutes(deps) {
  const {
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
  } = deps;

  // ===== Авторизация =====
  app.post('/api/register', authRateLimit, async (req, res) => {
    try {
      const { name, login, pass } = req.body || {};
      const normalizedLogin = normalizeLogin(login);
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
        return res.status(400).json({ error: 'Имя должно содержать от 1 до 100 символов' });
      }
      if (!normalizedLogin)
        return res.status(400).json({ error: 'Введите корректный e-mail или номер телефона' });
      if (typeof pass !== 'string' || pass.length < 8 || Buffer.byteLength(pass, 'utf8') > 72) {
        return res
          .status(400)
          .json({ error: 'Пароль должен содержать не менее 8 символов и не более 72 байт' });
      }
      const configuredAdmin = normalizeLogin(process.env.TECHSHOP_ADMIN_LOGIN || '');
      const role = configuredAdmin && normalizedLogin === configuredAdmin ? 'admin' : 'customer';
      const hash = await bcrypt.hash(pass, 10);
      const result = await query(
        'INSERT INTO users (name, login, type, pass_hash, role) VALUES ($1,$2,$3,$4,$5) RETURNING id, name, login, role',
        [name.trim(), normalizedLogin, normalizedLogin.includes('@') ? 'email' : 'phone', hash, role]
      );
      const user = result.rows[0];
      res.status(201).json({ ...user, token: await createSession(user) });
    } catch (e) {
      if (e.code === '23505' || e.errcode === 2067 || /UNIQUE constraint failed/.test(e.message || '')) {
        return res.status(400).json({ error: 'Этот номер/e-mail уже зарегистрирован' });
      }
      console.error(e);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  app.post('/api/login', authRateLimit, async (req, res) => {
    try {
      const { login, pass } = req.body || {};
      const normalizedLogin = normalizeLogin(login);
      if (!normalizedLogin || typeof pass !== 'string' || Buffer.byteLength(pass, 'utf8') > 72) {
        return res.status(400).json({ error: 'Введите корректный логин и пароль' });
      }
      const result = await query('SELECT id, name, login, pass_hash, role FROM users WHERE login = $1', [
        normalizedLogin
      ]);
      const stored = result.rows[0];
      if (!stored || !(await bcrypt.compare(pass, stored.pass_hash))) {
        return res.status(400).json({ error: 'Неверный номер/e-mail или пароль' });
      }
      const user = { id: stored.id, name: stored.name, login: stored.login, role: stored.role };
      res.json({ ...user, token: await createSession(user) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  app.post('/api/logout', requireAuth, async (req, res) => {
    try {
      await query('DELETE FROM sessions WHERE token_hash = $1', [req.authTokenHash]);
      res.json({ ok: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось завершить сеанс' });
    }
  });

  app.get('/api/me', requireAuth, (req, res) => res.json(req.user));

  // ===== Товары (чтение через VIEW v_catalog_full + CRUD) =====
  app.get('/api/products', async (req, res) => {
    try {
      const params = [];
      const where = [];
      const add = (value) => {
        params.push(value);
        return `$${params.length}`;
      };
      const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim().slice(0, 80) : '';
      const brand = typeof req.query.brand === 'string' ? req.query.brand.trim().toLowerCase() : '';
      const minPrice =
        req.query.minPrice === undefined || req.query.minPrice === '' ? null : Number(req.query.minPrice);
      const maxPrice =
        req.query.maxPrice === undefined || req.query.maxPrice === '' ? null : Number(req.query.maxPrice);
      if (search) {
        const term = add(`%${search.toLowerCase()}%`);
        where.push(
          `(LOWER(p.name) LIKE ${term} OR LOWER(COALESCE(p.name_kk, '')) LIKE ${term} OR LOWER(COALESCE(p.name_en, '')) LIKE ${term} OR LOWER(b.name) LIKE ${term} OR LOWER(c.name) LIKE ${term} OR LOWER(c.name_kk) LIKE ${term} OR LOWER(c.name_en) LIKE ${term})`
        );
      }
      if (category)
        where.push(
          `(c.name = ${add(category)} OR c.name_kk = $${params.length} OR c.name_en = $${params.length})`
        );
      if (brand) where.push(`b.slug = ${add(brand)}`);
      if (minPrice !== null && Number.isFinite(minPrice) && minPrice >= 0)
        where.push(`p.price >= ${add(minPrice)}`);
      if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice >= 0)
        where.push(`p.price <= ${add(maxPrice)}`);
      if (['1', 'true'].includes(String(req.query.inStock || '').toLowerCase())) where.push('p.stock > 0');

      const requestedPage = Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
      const pageSize = Math.max(1, Math.min(48, Number.parseInt(req.query.pageSize, 10) || 12));
      const sortSql =
        {
          'price-asc': 'p.price ASC, p.id ASC',
          'price-desc': 'p.price DESC, p.id ASC',
          'rating-desc': 'p.rating DESC, p.id ASC',
          'name-asc': 'LOWER(p.name) ASC, p.id ASC',
          newest: 'p.created_at DESC, p.id DESC'
        }[req.query.sort] || 'p.id ASC';
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const fromSql =
        'FROM products p JOIN categories c ON c.id = p.category_id JOIN brands b ON b.id = p.brand_id';
      const countRes = await query(`SELECT COUNT(*) AS total ${fromSql} ${whereSql}`, params);
      const total = Number(countRes.rows[0]?.total || 0);
      const totalPages = Math.ceil(total / pageSize);
      const page = Math.min(requestedPage, totalPages || 1);
      const offset = (page - 1) * pageSize;
      const limitRef = add(pageSize),
        offsetRef = add(offset);
      const result = await query(
        `${CATALOG_SELECT} ${whereSql} ORDER BY ${sortSql} LIMIT ${limitRef} OFFSET ${offsetRef}`,
        params
      );
      res.json({ items: result.rows, total, page, pageSize, totalPages });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось загрузить каталог' });
    }
  });

  app.post('/api/products', requireAuth, requireAdmin, async (req, res) => {
    const parsed = parseProduct(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    try {
      const p = parsed.value;
      const inserted = await query(
        `INSERT INTO products (category_id, brand_id, photo, name, name_kk, name_en, description, description_kk, description_en, price, old_price, stock, rating, reviews)
       VALUES ((SELECT id FROM categories WHERE name = $1), (SELECT id FROM brands WHERE slug = $2), $3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING id`,
        [
          p.cat,
          p.brand,
          p.photo,
          p.name,
          p.name_kk,
          p.name_en,
          p.description,
          p.description_kk,
          p.description_en,
          p.price,
          p.old,
          p.stock,
          p.rating,
          p.reviews
        ]
      );
      res.status(201).json(await fetchProductById(inserted.rows[0].id));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось добавить товар' });
    }
  });

  app.put('/api/products/:id', requireAuth, requireAdmin, async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Неверный ID товара' });
    const parsed = parseProduct(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    try {
      const p = parsed.value;
      const updated = await query(
        `UPDATE products
       SET category_id = (SELECT id FROM categories WHERE name = $1),
           brand_id = (SELECT id FROM brands WHERE slug = $2),
           photo=$3, name=$4, name_kk=$5, name_en=$6,
           description=$7, description_kk=$8, description_en=$9,
           price=$10, old_price=$11, stock=$12, rating=$13, reviews=$14
       WHERE id=$15 RETURNING id`,
        [
          p.cat,
          p.brand,
          p.photo,
          p.name,
          p.name_kk,
          p.name_en,
          p.description,
          p.description_kk,
          p.description_en,
          p.price,
          p.old,
          p.stock,
          p.rating,
          p.reviews,
          id
        ]
      );
      if (!updated.rows[0]) return res.status(404).json({ error: 'Товар не найден' });
      res.json(await fetchProductById(id));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось изменить товар' });
    }
  });

  app.delete('/api/products/:id', requireAuth, requireAdmin, async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Неверный ID товара' });
    try {
      const result = await query('DELETE FROM products WHERE id=$1 RETURNING id', [id]);
      if (!result.rows[0]) return res.status(404).json({ error: 'Товар не найден' });
      res.json({ ok: true, id: result.rows[0].id });
    } catch (e) {
      if (e.code === '23503') {
        return res.status(400).json({ error: 'Нельзя удалить товар, который уже присутствует в заказах' });
      }
      console.error(e);
      res.status(500).json({ error: 'Не удалось удалить товар' });
    }
  });

  // ===== Избранное (таблица favorites с составным PK) =====
  app.get('/api/favorites', requireAuth, async (req, res) => {
    try {
      const result = await query(
        'SELECT product_id FROM favorites WHERE user_id = $1 ORDER BY created_at DESC',
        [req.user.id]
      );
      res.json(result.rows.map((r) => r.product_id));
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось загрузить избранное' });
    }
  });

  app.post('/api/favorites/:productId', requireAuth, async (req, res) => {
    const productId = parsePositiveId(req.params.productId);
    if (!productId) return res.status(400).json({ error: 'Неверный ID товара' });
    try {
      await query('INSERT INTO favorites (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        req.user.id,
        productId
      ]);
      res.status(201).json({ ok: true, productId });
    } catch (e) {
      if (e.code === '23503') return res.status(404).json({ error: 'Товар не найден' });
      console.error(e);
      res.status(500).json({ error: 'Не удалось добавить в избранное' });
    }
  });

  app.delete('/api/favorites/:productId', requireAuth, async (req, res) => {
    const productId = parsePositiveId(req.params.productId);
    if (!productId) return res.status(400).json({ error: 'Неверный ID товара' });
    try {
      await query('DELETE FROM favorites WHERE user_id = $1 AND product_id = $2', [req.user.id, productId]);
      res.json({ ok: true, productId });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось удалить из избранного' });
    }
  });

  // ===== Отзывы (триггер trg_reviews_sync_product пересчитывает rating и reviews) =====
  app.get('/api/products/:id/reviews', async (req, res) => {
    const productId = parsePositiveId(req.params.id);
    if (!productId) return res.status(400).json({ error: 'Неверный ID товара' });
    try {
      const result = await query(
        `SELECT r.id, r.product_id, r.rating, r.comment, r.created_at, u.name AS author_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.product_id = $1
       ORDER BY r.created_at DESC`,
        [productId]
      );
      res.json(result.rows);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось загрузить отзывы' });
    }
  });

  async function hasActiveProductOrder(userId, productId) {
    const result = await query(
      `SELECT 1 FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE o.user_id = $1 AND oi.product_id = $2 AND o.status <> 'cancelled'
     LIMIT 1`,
      [userId, productId]
    );
    return result.rows.length > 0;
  }

  app.get('/api/products/:id/review-eligibility', requireAuth, async (req, res) => {
    const productId = parsePositiveId(req.params.id);
    if (!productId) return res.status(400).json({ error: 'Неверный ID товара' });
    try {
      const productRes = await query('SELECT id FROM products WHERE id = $1', [productId]);
      if (!productRes.rows[0]) return res.status(404).json({ error: 'Товар не найден' });
      const purchased = !REQUIRE_PURCHASE_FOR_REVIEW || (await hasActiveProductOrder(req.user.id, productId));
      res.json({ eligible: purchased, requiresPurchase: REQUIRE_PURCHASE_FOR_REVIEW });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось проверить право на отзыв' });
    }
  });

  app.post('/api/products/:id/reviews', requireAuth, async (req, res) => {
    const productId = parsePositiveId(req.params.id);
    if (!productId) return res.status(400).json({ error: 'Неверный ID товара' });
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
    if (!Number.isSafeInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Оценка должна быть целым числом от 1 до 5' });
    }
    if (comment.length < 3 || comment.length > 500) {
      return res.status(400).json({ error: 'Отзыв должен содержать от 3 до 500 символов' });
    }
    try {
      const productRes = await query('SELECT id FROM products WHERE id = $1', [productId]);
      if (!productRes.rows[0]) return res.status(404).json({ error: 'Товар не найден' });
      if (REQUIRE_PURCHASE_FOR_REVIEW && !(await hasActiveProductOrder(req.user.id, productId))) {
        return res.status(403).json({ error: 'Отзыв доступен после оформления заказа на этот товар' });
      }
      await query(
        `INSERT INTO reviews (user_id, product_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, product_id)
       DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, created_at = CURRENT_TIMESTAMP`,
        [req.user.id, productId, rating, comment]
      );
      if (isSqlite()) {
        await query(
          `UPDATE products SET
           rating = COALESCE((SELECT ROUND(AVG(rating), 2) FROM reviews WHERE product_id = $1), 0),
           reviews = (SELECT COUNT(*) FROM reviews WHERE product_id = $1)
         WHERE id = $1`,
          [productId]
        );
      }
      const [product, reviewsRes] = await Promise.all([
        fetchProductById(productId),
        query(
          `SELECT r.id, r.product_id, r.rating, r.comment, r.created_at, u.name AS author_name
         FROM reviews r JOIN users u ON u.id = r.user_id
         WHERE r.product_id = $1 ORDER BY r.created_at DESC`,
          [productId]
        )
      ]);
      res.status(201).json({ product, reviews: reviewsRes.rows });
    } catch (e) {
      if (e.code === '23503') return res.status(404).json({ error: 'Товар не найден' });
      console.error(e);
      res.status(500).json({ error: 'Не удалось сохранить отзыв' });
    }
  });

  app.delete('/api/products/:id/reviews/:reviewId', requireAuth, async (req, res) => {
    const productId = parsePositiveId(req.params.id);
    const reviewId = parsePositiveId(req.params.reviewId);
    if (!productId || !reviewId) return res.status(400).json({ error: 'Неверный ID отзыва' });
    try {
      const deleted = await query(
        `DELETE FROM reviews
       WHERE id = $1 AND product_id = $2 AND (user_id = $3 OR $4 = 'admin')
       RETURNING id`,
        [reviewId, productId, req.user.id, req.user.role]
      );
      if (!deleted.rows.length) return res.status(404).json({ error: 'Отзыв не найден' });
      if (isSqlite()) {
        await query(
          `UPDATE products SET
           rating = COALESCE((SELECT ROUND(AVG(rating), 2) FROM reviews WHERE product_id = $1), 0),
           reviews = (SELECT COUNT(*) FROM reviews WHERE product_id = $1)
         WHERE id = $1`,
          [productId]
        );
      }
      res.json({ ok: true, product: await fetchProductById(productId) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось удалить отзыв' });
    }
  });

  // ===== Заказы (транзакция BEGIN/COMMIT + триггер пересчёта суммы) =====
  async function fetchOrdersWithItems(whereSql = '', params = []) {
    const ordersSql = !isSqlite()
      ? `SELECT order_id AS id, user_id, customer_name, customer_login, status, total_price, shipping_address, distinct_items, total_qty, created_at
       FROM v_order_summary ${whereSql} ORDER BY created_at DESC`
      : `SELECT o.id, o.user_id, u.name AS customer_name, u.login AS customer_login, o.status, o.total_price, o.shipping_address,
              COUNT(oi.id) AS distinct_items, COALESCE(SUM(oi.qty), 0) AS total_qty, o.created_at
       FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN order_items oi ON oi.order_id = o.id
       ${whereSql.replace(/user_id/g, 'o.user_id')}
       GROUP BY o.id ORDER BY o.created_at DESC`;

    const ordersRes = await query(ordersSql, params);
    if (!ordersRes.rows.length) return [];

    const ids = ordersRes.rows.map((o) => o.id);
    const itemsSql = !isSqlite()
      ? `SELECT oi.order_id, oi.product_id, p.name AS product_name, p.name_kk, p.name_en, oi.qty, oi.unit_price
       FROM order_items oi JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ANY($1) ORDER BY oi.id`
      : `SELECT oi.order_id, oi.product_id, p.name AS product_name, p.name_kk, p.name_en, oi.qty, oi.unit_price
       FROM order_items oi JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id IN (${ids.map((_, i) => `$${i + 1}`).join(',')}) ORDER BY oi.id`;
    const itemsRes = await query(itemsSql, !isSqlite() ? [ids] : ids);

    const byOrder = new Map();
    for (const item of itemsRes.rows) {
      if (!byOrder.has(item.order_id)) byOrder.set(item.order_id, []);
      byOrder.get(item.order_id).push(item);
    }
    return ordersRes.rows.map((o) => ({ ...o, items: byOrder.get(o.id) || [] }));
  }

  app.get('/api/orders', requireAuth, async (req, res) => {
    try {
      const showAll = req.query.all === '1' && req.user.role === 'admin';
      const orders = showAll
        ? await fetchOrdersWithItems()
        : await fetchOrdersWithItems('WHERE user_id = $1', [req.user.id]);
      res.json(orders);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось загрузить заказы' });
    }
  });

  app.post('/api/orders', requireAuth, async (req, res) => {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const shippingAddress =
      typeof req.body?.shippingAddress === 'string' ? req.body.shippingAddress.trim() : '';
    if (shippingAddress.length < 5 || shippingAddress.length > 200) {
      return res.status(400).json({ error: 'Адрес доставки должен содержать от 5 до 200 символов' });
    }
    const merged = new Map();
    for (const row of rawItems) {
      const productId = parsePositiveId(row?.productId);
      const qty = parsePositiveId(row?.qty);
      if (!productId || !qty) return res.status(400).json({ error: 'Некорректный состав заказа' });
      merged.set(productId, (merged.get(productId) || 0) + qty);
    }
    if (!merged.size) return res.status(400).json({ error: 'Корзина пуста' });

    try {
      const orderId = await withTransaction(async (exec) => {
        const orderRes = await exec(
          'INSERT INTO orders (user_id, status, total_price, shipping_address) VALUES ($1, $2, 0, $3) RETURNING id',
          [req.user.id, 'new', shippingAddress]
        );
        const createdId = orderRes.rows[0].id;
        let total = 0;

        for (const [productId, qty] of merged.entries()) {
          const lockSql = !isSqlite()
            ? 'SELECT id, name, price, stock FROM products WHERE id = $1 FOR UPDATE'
            : 'SELECT id, name, price, stock FROM products WHERE id = $1';
          const prodRes = await exec(lockSql, [productId]);
          const prod = prodRes.rows[0];
          if (!prod) throw Object.assign(new Error('Товар не найден'), { status: 404 });
          if (Number(prod.stock) < qty) {
            throw Object.assign(new Error(`Недостаточно на складе: ${prod.name} (остаток ${prod.stock})`), {
              status: 400
            });
          }
          await exec(
            'INSERT INTO order_items (order_id, product_id, qty, unit_price) VALUES ($1, $2, $3, $4)',
            [createdId, productId, qty, prod.price]
          );
          await exec('UPDATE products SET stock = stock - $1 WHERE id = $2', [qty, productId]);
          total += Number(prod.price) * qty;
        }

        if (isSqlite()) {
          await exec('UPDATE orders SET total_price = $1 WHERE id = $2', [total, createdId]);
        }
        return createdId;
      });

      const [created] = await fetchOrdersWithItems(!isSqlite() ? 'WHERE order_id = $1' : 'WHERE o.id = $1', [
        orderId
      ]);
      res.status(201).json(created);
    } catch (e) {
      if (e.status) return res.status(e.status).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Не удалось оформить заказ' });
    }
  });

  app.patch('/api/orders/:id/status', requireAuth, requireAdmin, async (req, res) => {
    const id = parsePositiveId(req.params.id);
    const status = req.body?.status;
    if (!id) return res.status(400).json({ error: 'Неверный ID заказа' });
    if (!ORDER_STATUSES.includes(status))
      return res.status(400).json({ error: 'Недопустимый статус заказа' });

    try {
      await withTransaction(async (exec) => {
        const existing = await exec('SELECT id, status FROM orders WHERE id = $1', [id]);
        if (!existing.rows[0]) throw Object.assign(new Error('Заказ не найден'), { status: 404 });
        const prevStatus = existing.rows[0].status;
        if (prevStatus === 'cancelled' && status !== 'cancelled') {
          throw Object.assign(new Error('Отменённый заказ нельзя восстановить; оформите новый'), {
            status: 400
          });
        }
        if (prevStatus !== 'cancelled' && status === 'cancelled') {
          const items = await exec('SELECT product_id, qty FROM order_items WHERE order_id = $1', [id]);
          for (const item of items.rows) {
            await exec('UPDATE products SET stock = stock + $1 WHERE id = $2', [item.qty, item.product_id]);
          }
        }
        await exec('UPDATE orders SET status = $1 WHERE id = $2', [status, id]);
      });
      const [updated] = await fetchOrdersWithItems(!isSqlite() ? 'WHERE order_id = $1' : 'WHERE o.id = $1', [
        id
      ]);
      res.json(updated);
    } catch (e) {
      if (e.status) return res.status(e.status).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Не удалось обновить статус заказа' });
    }
  });

  // ===== SQL-аналитика, представления (VIEW) и метаданные схемы =====
  const SQL_PRESETS = {
    category_stats: {
      title: 'Статистика по категориям (VIEW v_category_stats: LEFT JOIN + GROUP BY)',
      sql: 'SELECT * FROM v_category_stats;'
    },
    top_products: {
      title: 'Топ товаров с ранжированием (VIEW v_top_products: DENSE_RANK OVER)',
      sql: 'SELECT * FROM v_top_products;'
    },
    brand_share_cte: {
      title: 'Доля брендов в складских остатках (CTE WITH + RANK OVER)',
      sql: `WITH brand_inventory AS (
  SELECT b.name AS brand_name, b.country, COUNT(p.id)::integer AS sku_count,
         COALESCE(SUM(p.stock), 0)::integer AS total_units,
         COALESCE(SUM(p.price::bigint * p.stock), 0)::bigint AS inventory_value
  FROM brands b LEFT JOIN products p ON p.brand_id = b.id
  GROUP BY b.id, b.name, b.country
)
SELECT brand_name, country, sku_count, total_units, inventory_value,
       ROUND(inventory_value * 100.0 / NULLIF(SUM(inventory_value) OVER (), 0), 2) AS share_percent,
       RANK() OVER (ORDER BY inventory_value DESC)::integer AS value_rank
FROM brand_inventory ORDER BY inventory_value DESC;`
    },
    above_avg_subquery: {
      title: 'Товары дороже средней цены каталога (Подзапрос + INNER JOIN)',
      sql: `SELECT p.id, p.name, c.name AS category, b.name AS brand, p.price,
       (SELECT ROUND(AVG(price))::integer FROM products) AS catalog_avg_price
FROM products p
JOIN categories c ON c.id = p.category_id
JOIN brands b ON b.id = p.brand_id
WHERE p.price > (SELECT AVG(price) FROM products)
ORDER BY p.price DESC;`
    },
    active_customers_having: {
      title: 'Активные покупатели (JOIN + GROUP BY + HAVING)',
      sql: `SELECT u.id, u.name, u.login, u.role,
       COUNT(o.id)::integer AS orders_count,
       COALESCE(SUM(o.total_price), 0)::bigint AS total_spent
FROM users u
JOIN orders o ON o.user_id = u.id
WHERE o.status <> 'cancelled'
GROUP BY u.id, u.name, u.login, u.role
HAVING COUNT(o.id) >= 1
ORDER BY total_spent DESC;`
    }
  };

  app.get('/api/analytics', requireAuth, requireAdmin, async (req, res) => {
    try {
      if (isSqlite()) {
        return res.json({
          engine: 'SQLite (fallback)',
          presets: Object.entries(SQL_PRESETS).map(([key, v]) => ({ key, ...v, rows: [] })),
          metadata: { tables: [], foreignKeys: [], views: [], triggers: [] }
        });
      }

      const [tablesRes, fkRes, viewsRes, triggersRes] = await Promise.all([
        pool.query(`
        SELECT c.relname AS table_name,
               COALESCE(s.n_live_tup, 0)::integer AS approx_rows,
               pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY c.relname
      `),
        pool.query(`
        SELECT tc.table_name AS source_table, kcu.column_name AS source_column,
               ccu.table_name AS target_table, ccu.column_name AS target_column,
               tc.constraint_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
        JOIN information_schema.constraint_column_usage ccu
          ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
        WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
        ORDER BY tc.table_name, kcu.column_name
      `),
        pool.query(
          "SELECT table_name AS view_name FROM information_schema.views WHERE table_schema = 'public' ORDER BY table_name"
        ),
        pool.query(
          "SELECT trigger_name, event_object_table AS table_name, event_manipulation AS event, action_timing AS timing FROM information_schema.triggers WHERE trigger_schema = 'public' ORDER BY trigger_name"
        )
      ]);

      const presets = await Promise.all(
        Object.entries(SQL_PRESETS).map(async ([key, preset]) => {
          const result = await pool.query(preset.sql);
          return { key, title: preset.title, sql: preset.sql, rows: result.rows };
        })
      );

      res.json({
        engine: 'PostgreSQL 18 (demo)',
        metadata: {
          tables: tablesRes.rows,
          foreignKeys: fkRes.rows,
          views: viewsRes.rows,
          triggers: triggersRes.rows
        },
        presets
      });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Не удалось получить SQL-аналитику' });
    }
  });
};
