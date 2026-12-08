(() => {
  const i18n = window.TechShopI18n,
    common = window.TechShop,
    page = document.body.dataset.page,
    $ = (selector) => document.querySelector(selector);
  const { esc, money, token, headers, api } = common;
  const lang = () => i18n.getLanguage();
  const nameOf = (p) => (lang() === 'kk' && p.name_kk) || (lang() === 'en' && p.name_en) || p.name;
  const descOf = (p) =>
    (lang() === 'kk' && p.description_kk) || (lang() === 'en' && p.description_en) || p.description || '';
  const statusOf = (s) =>
    i18n.t(
      { new: 'Новый', paid: 'Оплачен', shipped: 'Отправлен', delivered: 'Доставлен', cancelled: 'Отменён' }[
        s
      ] || s
    );
  const imgUrl = (file) => {
    if (!file) return '';
    if (file.startsWith('/products/') || file.startsWith('/uploads/')) return file;
    if (/^https?:\/\//i.test(file)) {
      try {
        const u = new URL(file);
        return ['http:', 'https:'].includes(u.protocol) ? u.href : '';
      } catch {
        return '';
      }
    }
    return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(String(file).replace(/ /g, '_'))}?width=900`;
  };
  const getProducts = async () => {
    const data = await api('/api/products?pageSize=48');
    return data.items || [];
  };
  const loginPrompt = () =>
    `<section class="page-panel page-empty"><p>${esc(i18n.t('Войдите в аккаунт, чтобы открыть этот раздел.'))}</p><a class="page-button" href="/?auth=1">${esc(i18n.t('Вход'))}</a></section>`;
  function addCart(id, product) {
    const cart = window.TechShopCart.load();
    cart[id] = Math.min(99, Number(cart[id] || 0) + 1);
    window.TechShopCart.remember(product);
    return window.TechShopCart.save(cart);
  }
  async function favorites() {
    const host = $('#pageContent');
    if (!token()) {
      host.innerHTML = loginPrompt();
      return;
    }
    host.textContent = i18n.t('Загрузка…');
    try {
      const [ids, products] = await Promise.all([api('/api/favorites'), getProducts()]);
      const selected = new Set(ids.map(Number)),
        list = products.filter((p) => selected.has(Number(p.id)));
      host.className = list.length ? 'page-grid' : 'page-panel page-empty';
      host.innerHTML = list.length
        ? list
            .map(
              (p) =>
                `<article class="page-card"><a href="/product.html?id=${Number(p.id)}"><div class="page-card-photo">${imgUrl(p.photo) ? `<img src="${esc(imgUrl(p.photo))}" alt="${esc(nameOf(p))}" loading="lazy" onerror="this.remove()">` : ''}</div></a><h2><a href="/product.html?id=${Number(p.id)}">${esc(nameOf(p))}</a></h2><p>${money(p.price)} · ${esc(i18n.t('Остаток'))}: ${Number(p.stock || 0)}</p><div class="page-actions"><a class="page-button secondary" href="/product.html?id=${Number(p.id)}">${esc(i18n.t('Подробнее'))}</a><button class="page-button danger" data-remove-favorite="${Number(p.id)}">${esc(i18n.t('Убрать из избранного'))}</button></div></article>`
            )
            .join('')
        : `<p>${esc(i18n.t('В избранном пока нет товаров.'))}</p><a class="page-button" href="/">${esc(i18n.t('Перейти в каталог'))}</a>`;
    } catch (e) {
      host.className = 'page-panel page-empty page-error';
      host.textContent = i18n.t(e.message);
    }
  }
  function renderOrders(orders) {
    const host = $('#pageContent');
    host.className = orders.length ? 'order-list' : 'page-panel page-empty';
    host.innerHTML = orders.length
      ? orders
          .map(
            (o) =>
              `<article class="page-panel"><div class="order-headline"><b>#${Number(o.id)} · ${new Date(o.created_at).toLocaleString(lang() === 'kk' ? 'kk-KZ' : lang() === 'en' ? 'en-US' : 'ru-RU')}</b><span class="order-status">${esc(statusOf(o.status))}</span></div>${o.shipping_address ? `<p class="product-meta">${esc(i18n.t('Адрес доставки'))}: ${esc(o.shipping_address)}</p>` : ''}<ul class="order-items">${(o.items || []).map((it) => `<li>${esc((lang() === 'kk' && it.name_kk) || (lang() === 'en' && it.name_en) || it.product_name)} × ${Number(it.qty)} — ${money(Number(it.unit_price) * Number(it.qty))}</li>`).join('')}</ul><div class="checkout-line"><span>${esc(i18n.t('Сумма заказа'))}</span><b>${money(o.total_price)}</b></div></article>`
          )
          .join('')
      : `<p>${esc(i18n.t('Заказов пока нет'))}</p><a class="page-button" href="/">${esc(i18n.t('Перейти в каталог'))}</a>`;
  }
  async function orders() {
    const host = $('#pageContent');
    if (!token()) {
      host.innerHTML = loginPrompt();
      return;
    }
    host.textContent = i18n.t('Загрузка…');
    try {
      renderOrders(await api('/api/orders'));
    } catch (e) {
      host.className = 'page-panel page-empty page-error';
      host.textContent = i18n.t(e.message);
    }
  }
  let product = null;
  async function reviews(id) {
    const list = await api(`/api/products/${encodeURIComponent(id)}/reviews`);
    $('#reviewsList').innerHTML = list.length
      ? list
          .map(
            (r) =>
              `<article class="review-card"><div class="order-headline"><b>${esc(r.author_name)}</b><span>${'★'.repeat(Number(r.rating))} (${Number(r.rating)}/5)</span></div><p>${esc(r.comment)}</p><small>${new Date(r.created_at).toLocaleDateString(lang() === 'kk' ? 'kk-KZ' : lang() === 'en' ? 'en-US' : 'ru-RU')}</small></article>`
          )
          .join('')
      : `<p class="page-empty">${esc(i18n.t('Отзывов пока нет — будьте первым!'))}</p>`;
  }
  async function configureReviewForm(productId) {
    const form = $('#reviewForm'),
      hint = $('#reviewEligibilityMessage');
    form.hidden = true;
    hint.textContent = '';
    if (!token()) {
      hint.textContent = i18n.t('Войдите в аккаунт, чтобы оставить отзыв');
      return;
    }
    try {
      const eligibility = await api(`/api/products/${encodeURIComponent(productId)}/review-eligibility`);
      form.hidden = !eligibility.eligible;
      if (!eligibility.eligible)
        hint.textContent = i18n.t('Отзыв доступен после оформления заказа на этот товар');
    } catch {
      hint.textContent = i18n.t('Войдите в аккаунт заново');
    }
  }
  async function productPage() {
    const host = $('#productContent'),
      id = new URLSearchParams(location.search).get('id');
    host.textContent = i18n.t('Загрузка…');
    if (!/^\d+$/.test(id || '')) {
      host.textContent = i18n.t('Товар не найден');
      return;
    }
    try {
      const list = await getProducts();
      product = list.find((p) => Number(p.id) === Number(id));
      if (!product) {
        host.textContent = i18n.t('Товар не найден');
        return;
      }
      const photo = imgUrl(product.photo),
        stock = Number(product.stock || 0);
      host.className = 'page-panel';
      host.innerHTML = `<div class="product-layout"><div class="product-photo">${photo ? `<img src="${esc(photo)}" alt="${esc(nameOf(product))}" onerror="this.remove()">` : esc(i18n.t('Фото товара не указано.'))}</div><div class="product-info"><p class="product-meta">${esc(i18n.t(product.cat))} · ${esc(product.brand_name || product.brand || '')}</p><h1>${esc(nameOf(product))}</h1><a href="#reviewsPanel">⭐ ${Number(product.rating || 0).toFixed(1)} · ${Number(product.reviews || 0)} ${esc(i18n.t('отзывов'))}</a><div class="product-price">${money(product.price)}</div>${product.old ? `<div class="product-old">${money(product.old)}</div>` : ''}<div class="product-meta">${esc(i18n.t(stock ? 'В наличии' : 'Нет в наличии'))}: ${stock} ${esc(i18n.t('шт.'))}</div><p class="product-description">${esc(descOf(product) || i18n.t('Описание товара ещё не добавлено.'))}</p><button class="page-button" data-add-cart="${Number(product.id)}" ${stock < 1 ? 'disabled' : ''}>${esc(i18n.t('Добавить в корзину'))}</button><p id="productMessage" aria-live="polite"></p></div></div>`;
      $('#reviewsPanel').hidden = false;
      await reviews(product.id);
      await configureReviewForm(product.id);
    } catch (e) {
      host.className = 'page-panel page-empty page-error';
      host.textContent = i18n.t(e.message);
    }
  }
  async function checkout() {
    const host = $('#checkoutItems');
    if (!token()) {
      host.innerHTML = loginPrompt();
      $('#checkoutForm').hidden = true;
      return;
    }
    host.textContent = i18n.t('Загрузка…');
    const cart = window.TechShopCart.load();
    try {
      const products = await getProducts();
      products.forEach((p) => window.TechShopCart.remember(p));
      const lines = Object.entries(cart)
        .map(([id, qty]) => ({ p: products.find((x) => Number(x.id) === Number(id)), qty: Number(qty) }))
        .filter((x) => x.p && Number.isSafeInteger(x.qty) && x.qty > 0);
      host.innerHTML = lines.length
        ? lines
            .map(
              (x) =>
                `<div class="checkout-line"><span>${esc(nameOf(x.p))} × ${x.qty}</span><b>${money(x.p.price * x.qty)}</b></div>`
            )
            .join('')
        : `<p>${esc(i18n.t('Корзина пуста'))}</p><a class="page-button" href="/">${esc(i18n.t('Перейти в каталог'))}</a>`;
      $('#checkoutTotal').textContent = money(lines.reduce((n, x) => n + Number(x.p.price) * x.qty, 0));
      $('#placeOrder').disabled = !lines.length;
      $('#checkoutForm').dataset.items = JSON.stringify(
        lines.map((x) => ({ productId: Number(x.p.id), qty: x.qty }))
      );
    } catch (e) {
      host.textContent = i18n.t(e.message);
      $('#placeOrder').disabled = true;
    }
  }
  async function init() {
    i18n.translateDocument();
    if (page === 'favorites') await favorites();
    if (page === 'orders') await orders();
    if (page === 'product') await productPage();
    if (page === 'checkout') await checkout();
    document.addEventListener('click', async (e) => {
      const add = e.target.closest('[data-add-cart]');
      if (add) {
        const saved = addCart(Number(add.dataset.addCart), product);
        $('#productMessage').textContent = i18n.t(
          saved ? 'Товар добавлен в корзину' : 'Корзина сохранена только до закрытия страницы'
        );
      }
      const remove = e.target.closest('[data-remove-favorite]');
      if (remove) {
        try {
          await api(`/api/favorites/${encodeURIComponent(remove.dataset.removeFavorite)}`, {
            method: 'DELETE'
          });
          await favorites();
        } catch (err) {
          remove.textContent = i18n.t(err.message);
        }
      }
    });
    if ($('#reviewForm'))
      $('#reviewForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const msg = $('#reviewMessage');
        if (!token()) {
          msg.textContent = i18n.t('Войдите в аккаунт');
          return;
        }
        try {
          const r = await api(`/api/products/${encodeURIComponent(product.id)}/reviews`, {
            method: 'POST',
            body: JSON.stringify({
              rating: Number($('#reviewRating').value),
              comment: $('#reviewComment').value.trim()
            })
          });
          if (r.product) product = r.product;
          $('#reviewComment').value = '';
          msg.textContent = i18n.t('Отзыв сохранён');
          await productPage();
        } catch (err) {
          msg.textContent = i18n.t(err.message);
        }
      });
    if ($('#checkoutForm'))
      $('#checkoutForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = $('#checkoutForm'),
          msg = $('#checkoutMessage'),
          items = JSON.parse(form.dataset.items || '[]');
        if (!items.length) {
          msg.textContent = i18n.t('Корзина пуста');
          return;
        }
        if (!form.reportValidity()) return;
        $('#placeOrder').disabled = true;
        try {
          const o = await api('/api/orders', {
            method: 'POST',
            body: JSON.stringify({ items, shippingAddress: $('#shippingAddress').value.trim() })
          });
          window.TechShopCart.save({});
          msg.className = 'page-notice';
          msg.textContent = `${i18n.t('Учебный заказ сохранён. Онлайн-оплата не подключена.')} #${Number(o.id)}`;
          form.reset();
          await checkout();
        } catch (err) {
          msg.className = 'page-error';
          msg.textContent = i18n.t(err.message);
          $('#placeOrder').disabled = false;
        }
      });
  }
  i18n.ready.then(init).catch(init);
  window.addEventListener('techshop:languagechange', () => {
    i18n.translateDocument();
    if (page === 'favorites') favorites();
    if (page === 'orders') orders();
    if (page === 'product') productPage();
    if (page === 'checkout') checkout();
  });
})();
