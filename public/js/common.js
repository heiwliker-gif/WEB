(() => {
  const esc = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
    );
  const token = () => {
    try {
      return sessionStorage.getItem('ts_token') || '';
    } catch {
      return '';
    }
  };
  const headers = (json = true) => ({
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token() ? { Authorization: `Bearer ${token()}` } : {})
  });
  const language = () => window.TechShopI18n?.getLanguage?.() || 'ru';
  const money = (value) =>
    new Intl.NumberFormat(language() === 'kk' ? 'kk-KZ' : language() === 'en' ? 'en-US' : 'ru-RU').format(
      Number(value) || 0
    ) + ' ₸';
  async function api(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: {
        ...headers(
          options.body !== undefined &&
            (typeof FormData === 'undefined' || !(options.body instanceof FormData))
        ),
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw Object.assign(new Error(data.error || 'Не удалось выполнить запрос'), {
        status: response.status
      });
    return data;
  }
  window.TechShop = { esc, money, token, headers, api };
})();
