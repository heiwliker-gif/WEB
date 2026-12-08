const common = window.TechShop;
const esc = common.esc;
// ===== ИЛЛЮСТРАЦИИ ТОВАРОВ (встроенные SVG — всегда отображаются, интернет не нужен) =====
const ICONS = {
  phone: `<svg viewBox="0 0 100 100"><rect x="29" y="6" width="42" height="88" rx="9" fill="#111827"/><rect x="32.5" y="10.5" width="35" height="79" rx="5.5" fill="#38bdf8"/><path d="M32.5 60 L67.5 36 V84 a5.5 5.5 0 0 1-5.5 5.5H38a5.5 5.5 0 0 1-5.5-5.5Z" fill="#0ea5e9"/><rect x="42" y="12.5" width="16" height="4" rx="2" fill="#111827"/></svg>`,
  laptop: `<svg viewBox="0 0 120 100"><rect x="20" y="14" width="80" height="54" rx="5" fill="#1f2937"/><rect x="25" y="19" width="70" height="44" rx="2" fill="#60a5fa"/><path d="M25 50 L60 30 L95 44 V63 H25Z" fill="#3b82f6"/><path d="M8 72 H112 L106 82 a4 4 0 0 1-3.6 2H17.6a4 4 0 0 1-3.6-2Z" fill="#9ca3af"/><rect x="50" y="72" width="20" height="3" rx="1.5" fill="#6b7280"/></svg>`,
  tv: `<svg viewBox="0 0 120 100"><rect x="8" y="14" width="104" height="62" rx="4" fill="#111827"/><rect x="12" y="18" width="96" height="54" rx="2" fill="#0ea5e9"/><path d="M12 56 L50 34 L78 50 L108 30 V72 H12Z" fill="#0f766e"/><circle cx="90" cy="30" r="6" fill="#fde68a"/><path d="M48 76 H72 L76 88 H44Z" fill="#6b7280"/><rect x="36" y="86" width="48" height="4" rx="2" fill="#4b5563"/></svg>`,
  washer: `<svg viewBox="0 0 100 100"><rect x="20" y="6" width="60" height="88" rx="6" fill="#e5e7eb"/><rect x="20" y="6" width="60" height="18" rx="6" fill="#d1d5db"/><circle cx="32" cy="15" r="4" fill="#6b7280"/><rect x="42" y="12" width="28" height="6" rx="3" fill="#9ca3af"/><circle cx="50" cy="58" r="25" fill="#9ca3af"/><circle cx="50" cy="58" r="20" fill="#93c5fd"/><path d="M32 60 q9-8 18 0 t18 0 V70 a20 20 0 0 1-36 0Z" fill="#3b82f6"/></svg>`,
  headphones: `<svg viewBox="0 0 100 100"><path d="M20 62 V50 a30 30 0 0 1 60 0 V62" fill="none" stroke="#111827" stroke-width="8" stroke-linecap="round"/><rect x="12" y="56" width="20" height="32" rx="9" fill="#374151"/><rect x="68" y="56" width="20" height="32" rx="9" fill="#374151"/><rect x="16" y="62" width="8" height="20" rx="4" fill="#9ca3af"/><rect x="76" y="62" width="8" height="20" rx="4" fill="#9ca3af"/></svg>`,
  gamepad: `<svg viewBox="0 0 120 100"><path d="M34 30 H86 C100 30 108 44 112 62 C115 76 108 84 98 80 C90 77 86 66 78 66 H42 C34 66 30 77 22 80 C12 84 5 76 8 62 C12 44 20 30 34 30Z" fill="#e5e7eb" stroke="#9ca3af" stroke-width="2"/><rect x="27" y="45" width="16" height="5" rx="2" fill="#374151"/><rect x="32.5" y="39.5" width="5" height="16" rx="2" fill="#374151"/><circle cx="82" cy="42" r="4" fill="#ef4444"/><circle cx="92" cy="50" r="4" fill="#22c55e"/><circle cx="72" cy="50" r="4" fill="#3b82f6"/><circle cx="82" cy="58" r="4" fill="#facc15"/><circle cx="48" cy="62" r="7" fill="#374151"/><circle cx="72" cy="62" r="7" fill="#374151"/></svg>`,
  card: `<svg viewBox="0 0 120 100"><rect x="10" y="22" width="100" height="62" rx="8" fill="#fff"/><rect x="10" y="36" width="100" height="12" fill="#1f2937"/><rect x="20" y="58" width="40" height="6" rx="3" fill="#9ca3af"/><rect x="20" y="70" width="24" height="6" rx="3" fill="#d1d5db"/><circle cx="88" cy="68" r="9" fill="#f97316"/><circle cx="98" cy="68" r="9" fill="#facc15" fill-opacity=".85"/></svg>`
};

// Реальные фото из Wikimedia Commons (свободные лицензии).
// Сначала грузится миниатюра, если не вышло — запасная ссылка, если и она не сработала — встроенная иллюстрация.
const HASH = {
  'IPhone_17_Pro_Max_(cropped).jpg': '3/3a',
  'DualSense_Edge_Controller.jpg': 'a/ac',
  'Ordinateur_portable_asus.jpg': '7/70',
  'Samsung_Galaxy_Z_Fold_6.jpg': '5/5c',
  'LG_4K_Curved_OLED_TV_(15021278560).jpg': '2/29',
  'Sony-WH-1000XM3-kabellose-Bluetooth-Noise-Cancelling-Kopfhoerer.4.jpg': 'c/c6',
  'Lavatrice_Bosch.JPG': 'e/eb',
  'Xiaomi_15_Ultra.jpg': '8/87'
};
const PHOTOS = {
  iphone: 'IPhone 17 Pro Max (cropped).jpg',
  dualsense: 'DualSense Edge Controller.jpg',
  laptop: 'Ordinateur portable asus.jpg',
  fold: 'Samsung Galaxy Z Fold 6.jpg',
  lgtv: 'LG 4K Curved OLED TV (15021278560).jpg',
  sony: 'Sony-WH-1000XM3-kabellose-Bluetooth-Noise-Cancelling-Kopfhoerer.4.jpg',
  bosch: 'Lavatrice Bosch.JPG',
  xiaomi: 'Xiaomi 15 Ultra.jpg'
}; // имена файлов на Wikimedia Commons
const photoSrc = (f) => {
  if (f.startsWith('/products/') || f.startsWith('/uploads/')) return [f, f];
  if (/^https?:\/\//i.test(f)) return [f, f];
  const n = f.replace(/ /g, '_'),
    e = encodeURIComponent(n),
    hash = HASH[n];
  const original = `https://commons.wikimedia.org/wiki/Special:FilePath/${e}?width=500`;
  return [
    hash ? `https://upload.wikimedia.org/wikipedia/commons/thumb/${hash}/${e}/500px-${e}` : original,
    original
  ];
};
function imgFail(img) {
  if (!img.dataset.tried) {
    img.dataset.tried = 1;
    img.src = img.dataset.fb;
  } else img.outerHTML = ICONS[img.dataset.type];
}
const attrEsc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const imgTag = (file, type, style = '', alt = '') => {
  const [a, b] = photoSrc(file);
  return `<img src="${attrEsc(a)}" data-fb="${attrEsc(b)}" data-type="${attrEsc(type)}" alt="${attrEsc(alt)}" referrerpolicy="no-referrer" style="${attrEsc(style)}" onerror="imgFail(this)">`;
};
const CAT_PHOTO = {
  phone: PHOTOS.fold,
  laptop: PHOTOS.laptop,
  tv: PHOTOS.lgtv,
  washer: PHOTOS.bosch,
  headphones: PHOTOS.sony,
  gamepad: PHOTOS.dualsense
};
// слайды баннера: фото вместо иллюстрации (кроме карты)
document.querySelectorAll('[data-icon]').forEach((el) => {
  const t = el.dataset.icon;
  el.innerHTML = CAT_PHOTO[t]
    ? imgTag(
        CAT_PHOTO[t],
        t,
        'max-width:100%;max-height:100%;object-fit:contain;border-radius:10px;box-shadow:0 8px 18px rgba(0,0,0,.35)'
      )
    : ICONS[t];
});

// ===== Каталог загружается из серверного API =====
// type — какая иллюстрация показывается; photo — необязательная ссылка на реальное фото (если не загрузится, остаётся иллюстрация)
const CATEGORIES = [
  { name: 'Смартфоны', type: 'phone' },
  { name: 'Ноутбуки', type: 'laptop' },
  { name: 'Телевизоры', type: 'tv' },
  { name: 'Бытовая техника', type: 'washer' },
  { name: 'Наушники', type: 'headphones' },
  { name: 'Игры', type: 'gamepad' }
];
let PRODUCTS = [];
const BRANDS = [
  ['apple', 'Apple'],
  ['samsung', 'Samsung'],
  ['sony', 'Sony'],
  ['lg', 'LG'],
  ['xiaomi', 'Xiaomi'],
  ['asus', 'ASUS']
];
const BRAND_NAME = {
  apple: 'Apple',
  samsung: 'Samsung',
  sony: 'Sony',
  lg: 'LG',
  xiaomi: 'Xiaomi',
  asus: 'ASUS',
  bosch: 'Bosch',
  playstation: 'PlayStation'
};
const logo = (b) => `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${b}.svg`;
const logoImg = (b, h) =>
  `<img src="${logo(b)}" alt="${BRAND_NAME[b]}" onerror="this.replaceWith(document.createTextNode('${BRAND_NAME[b]}'))">`;

// картинка товара: реальное фото (если указано и загрузилось) или иллюстрация
const pic = (p) => (p.photo ? imgTag(p.photo, p.type, '', productName(p)) : ICONS[p.type]);

const $ = (s) => document.querySelector(s);
const LANGUAGE_NAMES = { ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' };
let currentLanguage = ['ru', 'kk', 'en'].includes(localStorage.getItem('ts_lang'))
  ? localStorage.getItem('ts_lang')
  : 'ru';
const t = (source) => window.TechShopI18n.t(source);
function applyLanguage() {
  document.documentElement.lang = currentLanguage;
  window.TechShopI18n.translateDocument();
  $('#languagePicker').value = currentLanguage;
  $('#languagePicker').setAttribute('aria-label', t('Язык'));
  $('#q').placeholder = t('Поиск по товарам: смартфоны, ноутбуки, телевизоры...');
  $('.promo input').placeholder = t('Ваш e-mail');
  $('#aName').placeholder = t('Имя');
  $('#aLogin').placeholder = t('+7 777 123 45 67 или example@mail.com');
  $('#aPass').placeholder = t('Минимум 8 символов');
  $('#aPass2').placeholder = t('Повторите пароль');
  if ($('#revComment')) $('#revComment').placeholder = t('Напишите ваш отзыв...');
  const selectedCategory = $('#filterCategory').value,
    selectedBrand = $('#filterBrand').value;
  $('#filterCategory').innerHTML =
    `<option value="">${esc(t('Все категории'))}</option>` +
    CATEGORIES.map(
      (category) => `<option value="${esc(category.name)}">${esc(t(category.name))}</option>`
    ).join('');
  $('#filterBrand').innerHTML =
    `<option value="">${esc(t('Все бренды'))}</option>` +
    Object.entries(BRAND_NAME)
      .map(([slug, name]) => `<option value="${esc(slug)}">${esc(name)}</option>`)
      .join('');
  $('#filterCategory').value = selectedCategory;
  $('#filterBrand').value = selectedBrand;
  if (typeof render === 'function' && PRODUCTS.length) {
    render();
    updateCart();
  }
  if (typeof renderAuthBar === 'function') renderAuthBar();
  if (typeof setMode === 'function') setMode(mode);
}
$('#languagePicker').addEventListener('change', (event) => {
  currentLanguage = event.target.value;
  window.TechShopI18n.setLanguage(currentLanguage);
  applyLanguage();
});
window.addEventListener('techshop:languagechange', () => {
  currentLanguage = window.TechShopI18n.getLanguage();
  applyLanguage();
});
const fmt = common.money;
const initialParams = new URLSearchParams(location.search);
let activeCat = initialParams.get('category') || '',
  query = initialParams.get('search') || '',
  favsOnly = false;
let currentPage = Math.max(1, Number(initialParams.get('page')) || 1),
  catalogMeta = { total: 0, page: 1, pageSize: 12, totalPages: 0 };
let cart = window.TechShopCart.load(),
  favs = new Set();
$('#q').value = query;
$('#filterMin').value = initialParams.get('minPrice') || '';
$('#filterMax').value = initialParams.get('maxPrice') || '';
$('#filterBrand').value = initialParams.get('brand') || '';
$('#filterSort').value = initialParams.get('sort') || '';
$('#filterStock').checked = initialParams.get('inStock') === '1';
$('#filterCategory').value = activeCat;
const authHeaders = () => common.headers();

// ===== Категории =====
$('#cats').innerHTML = CATEGORIES.map(
  (c) =>
    `<a href="#catalog" class="cat" data-cat="${esc(c.name)}" aria-label="${esc(t(c.name))}"><div class="cat-icon-wrap">${imgTag(CAT_PHOTO[c.type], c.type, 'width:100%;height:100%;object-fit:cover;border-radius:50%', t(c.name))}</div>${t(c.name)}</a>`
).join('');
$('#filterCategory').innerHTML += CATEGORIES.map(
  (c) => `<option value="${esc(c.name)}">${esc(t(c.name))}</option>`
).join('');
$('#filterBrand').innerHTML += Object.entries(BRAND_NAME)
  .map(([slug, name]) => `<option value="${esc(slug)}">${esc(name)}</option>`)
  .join('');
$('#filterCategory').value = activeCat;

// ===== Бренды =====
$('#brands').innerHTML = BRANDS.map(([b]) => `<div class="brand">${logoImg(b)}</div>`).join('');

// ===== Товары =====
const productName = (p) =>
  (currentLanguage === 'kk' && p.name_kk) || (currentLanguage === 'en' && p.name_en) || p.name;
function reviewLabel(count) {
  if (currentLanguage === 'kk') return t('отзыв');
  if (currentLanguage === 'en') return t(Number(count) === 1 ? 'отзыв' : 'отзывов');
  const n = Number(count) % 100,
    last = n % 10;
  return t(
    n > 10 && n < 20 ? 'отзывов' : last === 1 ? 'отзыв' : last >= 2 && last <= 4 ? 'отзыва' : 'отзывов'
  );
}
function render() {
  const list = PRODUCTS.filter((p) => !favsOnly || favs.has(p.id));
  $('#catTitle').textContent = favsOnly
    ? t('Избранное')
    : activeCat
      ? t(activeCat)
      : query
        ? `${t('Результаты')}: «${query}»`
        : t('Хиты продаж');
  $('#empty').style.display = list.length ? 'none' : 'block';
  $('#catalogPagination').hidden = catalogMeta.totalPages < 2;
  $('#pageInfo').textContent = `${t('Страница')} ${catalogMeta.page} / ${catalogMeta.totalPages}`;
  $('#prevPage').disabled = catalogMeta.page <= 1;
  $('#nextPage').disabled = catalogMeta.page >= catalogMeta.totalPages;
  $('#products').innerHTML = list
    .map((p) => {
      const disc = p.old ? Math.round((1 - p.price / p.old) * 100) : 0;
      const stockVal = p.stock ?? 25;
      return `
      <div class="card">
        ${disc ? `<span class="tag">−${disc}%</span>` : ''}
        <button class="fav ${favs.has(p.id) ? 'on' : ''}" data-fav="${p.id}" aria-label="${esc(favs.has(p.id) ? t('Убрать из избранного') : t('Добавить в избранное'))}">${favs.has(p.id) ? '♥' : '♡'}</button>
        <a class="product-link" href="/product.html?id=${p.id}"><div class="img-wrap">${pic(p)}</div></a>
        <div class="brandrow">${logoImg(p.brand)}<span>${BRAND_NAME[p.brand]}</span></div>
        <h3><a class="product-link" href="/product.html?id=${p.id}">${esc(productName(p))}</a></h3>
        <button type="button" class="rating-btn" data-reviews="${p.id}">⭐ ${Number(p.rating).toFixed(1)} · ${new Intl.NumberFormat(LANGUAGE_NAMES[currentLanguage]).format(p.reviews)} ${t(reviewLabel(p.reviews))}</button>
        <div class="stock-line">${t('В наличии')}: ${stockVal} ${t('шт.')}</div>
        <div class="old">${p.old ? fmt(p.old) : ''}</div>
        <div class="price">${fmt(p.price)}</div>
        <div class="credit">${t('от')} ${fmt(Math.round(p.price / 12))} / ${t('мес.')}</div>
        <button class="buy" data-add="${p.id}" ${stockVal < 1 ? 'disabled' : ''}>${t('Добавить в корзину')}</button>
      </div>`;
    })
    .join('');
}

// ===== Клики =====
document.addEventListener('click', async (e) => {
  const catEl = e.target.closest('[data-cat]');
  if (catEl) {
    e.preventDefault();
    favsOnly = false;
    activeCat = catEl.dataset.cat;
    $('#filterCategory').value = activeCat;
    query = '';
    $('#q').value = '';
    currentPage = 1;
    loadCatalog();
    $('#catalog').scrollIntoView({ behavior: 'smooth' });
  }
  const add = e.target.closest('[data-add]');
  if (add) {
    const id = +add.dataset.add,
      product = PRODUCTS.find((p) => p.id === id);
    cart[id] = Math.min(99, (cart[id] || 0) + 1);
    window.TechShopCart.remember(product);
    const saved = window.TechShopCart.save(cart);
    updateCart();
    toast(t(saved ? 'Товар добавлен в корзину' : 'Корзина сохранена только до закрытия страницы'));
  }
  const revBtn = e.target.closest('[data-reviews]');
  if (revBtn) {
    openReviews(+revBtn.dataset.reviews);
  }
  const fav = e.target.closest('[data-fav]');
  if (fav) {
    const id = +fav.dataset.fav;
    const wasFav = favs.has(id);
    if (wasFav) favs.delete(id);
    else favs.add(id);
    syncFavBadge();
    render();
    if (sessionStorage.getItem('ts_token')) {
      try {
        await fetch(`/api/favorites/${id}`, { method: wasFav ? 'DELETE' : 'POST', headers: authHeaders() });
      } catch {}
    }
  }
});
function syncFavBadge() {
  $('#favBadge').textContent = favs.size;
  $('#favBadge').style.display = favs.size ? 'block' : 'none';
}
$('#favFilterBtn').onclick = (event) => {
  event.preventDefault();
  location.href = '/favorites.html';
};
$('#resetCat').onclick = (e) => {
  e.preventDefault();
  favsOnly = false;
  activeCat = '';
  query = '';
  currentPage = 1;
  $('#q').value = '';
  $('#filterCategory').value = '';
  $('#filterBrand').value = '';
  $('#filterMin').value = '';
  $('#filterMax').value = '';
  $('#filterSort').value = '';
  $('#filterStock').checked = false;
  loadCatalog();
};
function search() {
  favsOnly = false;
  query = $('#q').value.trim();
  activeCat = '';
  $('#filterCategory').value = '';
  currentPage = 1;
  loadCatalog();
  $('#catalog').scrollIntoView({ behavior: 'smooth' });
}
$('#catalogFilters').addEventListener('submit', (event) => {
  event.preventDefault();
  activeCat = $('#filterCategory').value;
  currentPage = 1;
  loadCatalog();
});
$('#prevPage').addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    loadCatalog();
  }
});
$('#nextPage').addEventListener('click', () => {
  if (currentPage < catalogMeta.totalPages) {
    currentPage++;
    loadCatalog();
  }
});

// ===== Корзина =====
function updateCart() {
  cart = window.TechShopCart.load();
  const ids = Object.keys(cart);
  const count = ids.reduce((s, id) => s + cart[id], 0);
  $('#cartBadge').textContent = count;
  $('#cartBadge').style.display = count ? 'block' : 'none';
  $('#cartItems').innerHTML = ids.length
    ? ids
        .map((id) => {
          const p = PRODUCTS.find((x) => x.id == id) ||
            window.TechShopCart.product(id) || {
              id: Number(id),
              name: `${t('Товар')} #${id}`,
              price: 0,
              type: 'phone'
            };
          return `<div class="crow"><div class="cart-img-wrap">${pic(p)}</div><span class="n">${esc(productName(p))}</span>
        <button type="button" aria-label="${esc(t('Уменьшить количество'))}" onclick="chg(${Number(id)},-1)">−</button>${cart[id]}<button type="button" aria-label="${esc(t('Увеличить количество'))}" onclick="chg(${Number(id)},1)">+</button>
        <b>${fmt(p.price * cart[id])}</b></div>`;
        })
        .join('')
    : `<p style="color:var(--muted);padding:20px 0">${t('Корзина пуста')}</p>`;
  $('#cartTotal').textContent = fmt(
    ids.reduce(
      (s, id) =>
        s +
        (PRODUCTS.find((x) => x.id == id) || window.TechShopCart.product(id) || { price: 0 }).price *
          cart[id],
      0
    )
  );
}
function chg(id, d) {
  cart = window.TechShopCart.load();
  cart[id] = Math.min(99, Number(cart[id] || 0) + d);
  if (cart[id] < 1) delete cart[id];
  window.TechShopCart.save(cart);
  updateCart();
}
function checkout() {
  location.href = '/checkout.html';
}
async function loadFavorites() {
  if (!sessionStorage.getItem('ts_token')) {
    favs = new Set();
    syncFavBadge();
    return;
  }
  try {
    const r = await fetch('/api/favorites', { headers: authHeaders() });
    if (r.ok) {
      favs = new Set(await r.json());
      syncFavBadge();
      render();
    }
  } catch {}
}
let activeReviewProductId = null;
let lastDialogTrigger = null;
function showDialog(id, focusSelector) {
  const dialog = $(id);
  lastDialogTrigger = document.activeElement;
  dialog.style.display = 'flex';
  dialog.querySelector(focusSelector)?.focus();
}
function hideDialog(id) {
  $(id).style.display = 'none';
  if (lastDialogTrigger?.isConnected) lastDialogTrigger.focus();
}
async function openReviews(productId) {
  activeReviewProductId = productId;
  const p = PRODUCTS.find((x) => x.id === productId);
  $('#reviewsTitle').textContent = p ? `${t('Отзывы о товаре')}: ${productName(p)}` : t('Отзывы о товаре');
  showDialog('#reviewsOverlay', '.modal-head button');
  $('#reviewForm').hidden = true;
  const hint = $('#reviewEligibilityMessage');
  if (!sessionStorage.getItem('ts_token')) hint.textContent = t('Войдите в аккаунт, чтобы оставить отзыв');
  else {
    hint.textContent = t('Проверяем право на отзыв…');
    try {
      const response = await fetch(`/api/products/${productId}/review-eligibility`, {
        headers: authHeaders()
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Ошибка сервера');
      $('#reviewForm').hidden = !result.eligible;
      hint.textContent = result.eligible ? '' : t('Отзыв доступен после оформления заказа на этот товар');
    } catch {
      hint.textContent = t('Войдите в аккаунт заново');
    }
  }
  await loadReviews(productId);
}
function closeReviews() {
  hideDialog('#reviewsOverlay');
}
async function loadReviews(productId) {
  try {
    const r = await fetch(`/api/products/${productId}/reviews`);
    const list = await r.json();
    $('#reviewsList').innerHTML = list.length
      ? list
          .map(
            (rv) => `
        <div class="review-item">
          <div style="display:flex;justify-content:space-between"><b>${esc(rv.author_name)}</b><span>${'★'.repeat(rv.rating)} (${rv.rating}/5)</span></div>
          <div style="margin-top:4px">${esc(rv.comment)}</div>
        </div>`
          )
          .join('')
      : `<p style="color:var(--muted)">${t('Отзывов пока нет — будьте первым!')}</p>`;
  } catch {
    $('#reviewsList').innerHTML = t('Ошибка сервера');
  }
}
$('#reviewForm').onsubmit = async (e) => {
  e.preventDefault();
  if (!activeReviewProductId) return;
  if (!sessionStorage.getItem('ts_token')) return toast(t('Войдите в аккаунт'));
  try {
    const r = await fetch(`/api/products/${activeReviewProductId}/reviews`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ rating: Number($('#revRating').value), comment: $('#revComment').value.trim() })
    });
    const data = await r.json();
    if (!r.ok) return toast(data.error || t('Ошибка сервера'));
    $('#revComment').value = '';
    toast(t('Отзыв сохранён'));
    if (data.product) {
      const idx = PRODUCTS.findIndex((x) => x.id === data.product.id);
      if (idx >= 0) PRODUCTS[idx] = data.product;
      render();
    }
    await loadReviews(activeReviewProductId);
  } catch {
    toast(t('Ошибка сервера'));
  }
};
$('#openOrders').onclick = (event) => {
  event.preventDefault();
  location.href = '/orders.html';
};
$('#reviewsOverlay').onclick = (e) => {
  if (e.target.id === 'reviewsOverlay') closeReviews();
};
function subscribe() {
  toast(t('Спасибо за подписку!'));
}
function closeCart() {
  hideDialog('#overlay');
}
$('#openCart').onclick = () => showDialog('#overlay', '#closeCart');
$('#closeCart').onclick = closeCart;
$('#overlay').onclick = (e) => {
  if (e.target.id === 'overlay') closeCart();
};

// ===== Регистрация / вход =====
// Вход и регистрация проходят через API; краткоживущий токен хранится в sessionStorage.
let mode = 'reg';
const getCur = () => {
  try {
    return JSON.parse(localStorage.getItem('ts_current') || 'null');
  } catch {
    return null;
  }
};

function renderAuthBar() {
  const u = getCur();
  $('#authBar').innerHTML = u
    ? `${u.role === 'admin' ? `<a href="/admin.html">${t('Управление товарами')}</a>` : ''}<span>👤 <b>${esc(u.name)}</b></span><button type="button" onclick="logout()">${t('Выйти')}</button>`
    : `<button type="button" onclick="openAuth('login')">${t('Вход')}</button><button type="button" class="reg" onclick="openAuth('reg')">${t('Регистрация')}</button>`;
}
function setMode(m) {
  mode = m;
  const reg = m === 'reg';
  $('#tabReg').classList.toggle('active', reg);
  $('#tabLogin').classList.toggle('active', !reg);
  $('#authTitle').textContent = reg ? t('Регистрация') : t('Вход в аккаунт');
  $('#nameRow').style.display = reg ? 'block' : 'none';
  $('#passRow').style.display = reg ? 'block' : 'none';
  $('#authSubmit').textContent = reg ? t('Регистрация') : t('Вход');
  $('#authErr').textContent = '';
}
let locked = true; // true — сайт закрыт, пока человек не войдёт
function openAuth(m) {
  setMode(m);
  showDialog('#authOverlay', mode === 'reg' ? '#aName' : '#aLogin');
}
function closeAuth() {
  if (locked) return;
  hideDialog('#authOverlay');
  $('#authForm').reset();
  $('#authErr').textContent = '';
}
function lock(m) {
  locked = true;
  $('#authOverlay').classList.add('gate');
  $('#authForm').reset();
  openAuth(m || 'reg');
}
function unlock() {
  locked = false;
  $('#authOverlay').classList.remove('gate');
  closeAuth();
}
async function logout() {
  const token = sessionStorage.getItem('ts_token');
  if (token)
    await fetch('/api/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(
      () => {}
    );
  sessionStorage.removeItem('ts_token');
  localStorage.removeItem('ts_current');
  favs = new Set();
  syncFavBadge();
  render();
  renderAuthBar();
  lock('login');
}

// Определяем, что ввёл человек: e-mail или номер телефона (Казахстан/Россия: +7, 8 или 10 цифр)
function parseLogin(v) {
  v = v.trim();
  if (v.includes('@')) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? { type: 'email', value: v.toLowerCase() } : null;
  }
  let d = v.replace(/\D/g, '');
  if (d.length === 11 && (d[0] === '8' || d[0] === '7')) d = '7' + d.slice(1);
  else if (d.length === 10) d = '7' + d;
  else if (d.length < 11 || d.length > 15) return null;
  return { type: 'phone', value: '+' + d };
}
const shown = (l) =>
  l.type === 'phone' ? l.value.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/, '+7 $1 $2 $3 $4') : l.value;

$('#authForm').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('#aName').value.trim(),
    pass = $('#aPass').value;
  const login = parseLogin($('#aLogin').value),
    err = $('#authErr');
  if (!login) return (err.textContent = t('Введите корректный номер телефона или e-mail'));
  if (mode === 'reg') {
    if (!name) return (err.textContent = t('Введите имя'));
    if (pass.length < 8 || new TextEncoder().encode(pass).length > 72)
      return (err.textContent = t('Пароль должен содержать не менее 8 символов и не более 72 байт'));
    if (pass !== $('#aPass2').value) return (err.textContent = t('Пароли не совпадают'));
  }
  try {
    const r = await fetch('/api/' + (mode === 'reg' ? 'register' : 'login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, login: login.value, type: login.type, pass })
    });
    const data = await r.json();
    if (!r.ok) return (err.textContent = t(data.error));
    sessionStorage.setItem('ts_token', data.token);
    const { token, ...profile } = data;
    localStorage.setItem('ts_current', JSON.stringify(profile));
    toast((mode === 'reg' ? t('Регистрация прошла успешно') : t('С возвращением')) + ', ' + data.name + '!');
    await loadFavorites();
  } catch {
    return (err.textContent = t('Нет связи с сервером (запущен ли node server.js?)'));
  }
  unlock();
  renderAuthBar();
};
$('#authOverlay').onclick = (e) => {
  if (e.target.id === 'authOverlay' && !locked) closeAuth();
};
document.addEventListener('keydown', (event) => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].find(
    (item) => item.style.display === 'flex'
  );
  if (!dialog) return;
  if (event.key === 'Escape') {
    if (dialog.id === 'reviewsOverlay') closeReviews();
    else if (dialog.id === 'overlay') closeCart();
    else closeAuth();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = [
    ...dialog.querySelectorAll(
      'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled])'
    )
  ].filter((element) => element.getClientRects().length > 0);
  if (!focusable.length) return;
  const first = focusable[0],
    last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

// ===== Слайдер =====
const slides = [...document.querySelectorAll('.slide')],
  dots = $('.dots');
let cur = 0,
  timer;
slides.forEach((_, i) => {
  const b = document.createElement('button');
  b.onclick = () => go(i);
  dots.appendChild(b);
});
function go(i) {
  cur = (i + slides.length) % slides.length;
  slides.forEach((s, k) => s.classList.toggle('active', k === cur));
  [...dots.children].forEach((d, k) => d.classList.toggle('active', k === cur));
  clearInterval(timer);
  timer = setInterval(() => go(cur + 1), 5000);
}
go(0);

// ===== Уведомление =====
let tt;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(tt);
  tt = setTimeout(() => t.classList.remove('show'), 2200);
}

async function loadCatalog() {
  $('#products').innerHTML = Array.from(
    { length: 6 },
    () => '<div class="catalog-skeleton" aria-hidden="true"></div>'
  ).join('');
  $('#empty').textContent = t('Загрузка каталога…');
  $('#empty').style.display = 'block';
  const params = new URLSearchParams({ page: String(currentPage), pageSize: '12' });
  const searchValue = $('#q').value.trim();
  const categoryValue = $('#filterCategory').value || activeCat;
  if (searchValue) params.set('search', searchValue);
  if (categoryValue) params.set('category', categoryValue);
  if ($('#filterBrand').value) params.set('brand', $('#filterBrand').value);
  if ($('#filterMin').value) params.set('minPrice', $('#filterMin').value);
  if ($('#filterMax').value) params.set('maxPrice', $('#filterMax').value);
  if ($('#filterSort').value) params.set('sort', $('#filterSort').value);
  if ($('#filterStock').checked) params.set('inStock', '1');
  try {
    const r = await fetch(`/api/products?${params}`);
    if (!r.ok) throw new Error('Не удалось загрузить каталог');
    const data = await r.json();
    PRODUCTS = data.items;
    catalogMeta = data;
    PRODUCTS.forEach((product) => window.TechShopCart.remember(product));
    render();
    updateCart();
  } catch (e) {
    $('#products').innerHTML = '';
    $('#empty').textContent = t(e.message);
    $('#empty').style.display = 'block';
  }
}
async function restoreSession() {
  const token = sessionStorage.getItem('ts_token');
  if (!token) {
    localStorage.removeItem('ts_current');
    renderAuthBar();
    lock('reg');
    return;
  }
  try {
    const r = await fetch('/api/me', { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error('Сеанс закончился');
    localStorage.setItem('ts_current', JSON.stringify(await r.json()));
    renderAuthBar();
    unlock();
    await loadFavorites();
  } catch {
    sessionStorage.removeItem('ts_token');
    localStorage.removeItem('ts_current');
    renderAuthBar();
    lock('login');
  }
}
applyLanguage();
window.TechShopI18n.ready.then(() => {
  currentLanguage = window.TechShopI18n.getLanguage();
  applyLanguage();
});
$('#authOverlay').classList.add('gate');
$('#authOverlay').style.display = 'flex';
loadCatalog();
restoreSession();
window.addEventListener('pageshow', () => {
  if (PRODUCTS.length) loadCatalog();
});
