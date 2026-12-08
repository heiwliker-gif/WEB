(() => {
  const escapeHtml = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
    );
  const readJson = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
    } catch {
      return fallback;
    }
  };
  const writeJson = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  };
  const readCart = () => {
    const raw = readJson('ts_cart', {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(
      Object.entries(raw)
        .filter(
          ([id, qty]) =>
            /^\d+$/.test(id) && Number(id) > 0 && Number.isSafeInteger(Number(qty)) && Number(qty) > 0
        )
        .map(([id, qty]) => [id, Math.min(99, Number(qty))])
    );
  };
  const cartApi = {
    load: readCart,
    save(cart) {
      const clean = {};
      for (const [id, qty] of Object.entries(cart || {}))
        if (/^\d+$/.test(id) && Number(id) > 0 && Number.isSafeInteger(Number(qty)) && Number(qty) > 0)
          clean[id] = Math.min(99, Number(qty));
      const saved = writeJson('ts_cart', clean);
      window.dispatchEvent(new CustomEvent('techshop:cartchange'));
      return saved;
    },
    count() {
      return Object.values(readCart()).reduce((sum, qty) => sum + qty, 0);
    },
    remember(product) {
      if (!product || !Number.isSafeInteger(Number(product.id))) return;
      const cache = readJson('ts_cart_meta', {});
      cache[product.id] = product;
      writeJson('ts_cart_meta', cache);
    },
    product(id) {
      const cache = readJson('ts_cart_meta', {});
      return cache[id] || null;
    }
  };
  window.TechShopCart = cartApi;
  const currentUser = readJson('ts_current', null);
  const page =
    document.body.dataset.page ||
    (location.pathname.endsWith('/admin.html')
      ? 'admin'
      : location.pathname.endsWith('/index.html') || location.pathname === '/'
        ? 'store'
        : 'content');
  const store = page === 'store';
  const categoryLinks = ['Смартфоны', 'Ноутбуки', 'Телевизоры', 'Бытовая техника', 'Наушники', 'Игры'];
  const categoryUrl = (name) => (store ? '#catalog' : `/?category=${encodeURIComponent(name)}#catalog`);
  const auth = store
    ? '<span class="auth" id="authBar"></span>'
    : currentUser
      ? `<span class="auth"><span>👤 <b>${escapeHtml(currentUser.name)}</b></span><button type="button" data-shell-logout>Выйти</button></span>`
      : '<span class="auth"><a href="/?auth=1">Вход</a> <a class="reg" href="/?auth=1">Регистрация</a></span>';
  const headerHost = document.getElementById('site-header');
  if (headerHost)
    headerHost.innerHTML = `
    <div class="site-topbar"><div class="site-shell-inner">
      <span>📍 Город: <b>Алматы</b></span>
      <div class="site-top-links">
        <a href="/about.html">О нас</a><a href="/delivery.html">Доставка и оплата</a><a href="/contacts.html">Контакты</a>
        <a href="tel:+77079683226">📞 +7 707 968 3226</a>
        <select class="language-picker" id="languagePicker" aria-label="Язык"><option value="ru">Русский</option><option value="kk">Қазақша</option><option value="en">English</option></select>
        ${auth}
      </div>
    </div></div>
    <div class="site-header"><div class="site-shell-inner site-head">
      <a href="/" class="logo">Tech<span>Shop</span></a>
      ${store ? '<button class="catalog-btn" type="button" onclick="document.querySelector(\'#catalog\').scrollIntoView({behavior:\'smooth\'})">☰ Каталог</button>' : '<a class="catalog-btn" href="/#catalog">☰ Каталог</a>'}
      <form class="search" id="siteSearch" ${store ? 'onsubmit="event.preventDefault(); search()"' : ''}>
        <input id="q" type="search" data-i18n-placeholder="Поиск по товарам: смартфоны, ноутбуки, телевизоры..." placeholder="Поиск по товарам: смартфоны, ноутбуки, телевизоры..."><button type="submit" data-i18n-aria="Поиск" aria-label="Поиск">🔍</button>
      </form>
      <div class="icons">
        <a class="icon" id="favFilterBtn" href="/favorites.html"><b>♡</b><span>Избранное</span>${store ? '<i class="badge" id="favBadge">0</i>' : ''}</a>
        <a class="icon" id="openOrders" href="/orders.html"><b>📦</b><span>Заказы</span></a>
        ${store ? '<button class="icon" id="openCart" type="button" aria-label="Корзина" data-i18n-aria="Корзина"><b>🛒</b><span>Корзина</span><i class="badge" id="cartBadge">0</i></button>' : '<a class="icon" href="/checkout.html" aria-label="Корзина" data-i18n-aria="Корзина"><b>🛒</b><span>Корзина</span><i class="badge" id="cartBadge">0</i></a>'}
      </div>
    </div>
    <nav class="site-nav"><div class="site-shell-inner">
      <a class="sale" href="/#catalog">🔥 Акции</a>${categoryLinks.map((name) => `<a href="${categoryUrl(name)}" data-cat="${escapeHtml(name)}">${escapeHtml(name === 'Игры' ? 'Игры и консоли' : name)}</a>`).join('')}
    </div></nav></div>`;
  const footerHost = document.getElementById('site-footer');
  if (footerHost)
    footerHost.innerHTML = `
    <footer class="site-footer"><div class="site-shell-inner"><div class="site-footer-cols">
      <div><h4>TechShop</h4><p>Учебный пример интернет-магазина электроники. Названия брендов принадлежат их владельцам; цены и наличие условные.</p></div>
      <div><h4>Покупателям</h4><ul><li><a href="/checkout.html">Как сделать заказ</a></li><li><a href="/delivery.html">Доставка</a></li><li><a href="/delivery.html">Оплата</a></li><li><a href="/orders.html">Мои заказы</a></li></ul></div>
      <div><h4>Компания</h4><ul><li><a href="/about.html">О нас</a></li><li><a href="/contacts.html">Контакты</a></li>${currentUser?.role === 'admin' ? '<li><a href="/admin.html">Управление товарами</a></li>' : ''}</ul></div>
      <div><h4>Контакты</h4><ul><li><a href="tel:+77079683226">📞 +7 707 968 3226</a></li><li><a href="mailto:heiwliker@gmail.com">✉️ heiwliker@gmail.com</a></li><li><a href="https://t.me/uslessxd" target="_blank" rel="noopener noreferrer">✈️ Telegram: @uslessxd</a></li><li>🕘 Ежедневно 09:00–21:00</li></ul></div>
    </div><div class="site-copy">© 2026 TechShop. Учебный проект.</div></div></footer>`;
  const syncCartBadge = () => {
    const badge = document.getElementById('cartBadge');
    if (!badge) return;
    const count = cartApi.count();
    badge.textContent = String(count);
    badge.style.display = count ? 'block' : 'none';
  };
  syncCartBadge();
  window.addEventListener('techshop:cartchange', syncCartBadge);
  window.addEventListener('storage', (event) => {
    if (event.key === 'ts_cart') syncCartBadge();
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'languagePicker') window.TechShopI18n?.setLanguage(event.target.value);
  });
  document.addEventListener('submit', (event) => {
    if (event.target.id !== 'siteSearch' || store) return;
    event.preventDefault();
    const term = document.getElementById('q')?.value.trim() || '';
    location.href = `/?search=${encodeURIComponent(term)}#catalog`;
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-shell-logout]')) {
      const token = sessionStorage.getItem('ts_token');
      fetch('/api/logout', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {} })
        .catch(() => {})
        .finally(() => {
          sessionStorage.removeItem('ts_token');
          localStorage.removeItem('ts_current');
          location.href = '/?auth=1';
        });
    }
  });
})();
