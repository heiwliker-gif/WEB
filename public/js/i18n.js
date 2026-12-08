(() => {
  const supported = ['ru', 'kk', 'en'];
  const stored = localStorage.getItem('ts_lang');
  let current = supported.includes(stored) ? stored : 'ru';
  const locales = { ru: { translations: {} }, kk: { translations: {} }, en: { translations: {} } };
  const originals = new WeakMap();
  const attrOriginals = new WeakMap();
  const languageNames = { ru: 'Русский', kk: 'Қазақша', en: 'English' };

  const t = (source) => {
    const key = String(source ?? '');
    const stockError = key.match(/^Недостаточно на складе: (.+) \(остаток (\d+)\)$/);
    if (stockError)
      return `${t('Недостаточно на складе:')} ${stockError[1]} (${t('остаток')} ${stockError[2]})`;
    return locales[current]?.translations?.[key] ?? locales.ru?.translations?.[key] ?? key;
  };
  function translateDocument() {
    document.documentElement.lang = current;
    const sourceTitle = document.documentElement.dataset.title;
    if (sourceTitle) document.title = t(sourceTitle);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement?.closest('script,style,noscript')) continue;
      if (!originals.has(node)) originals.set(node, node.nodeValue);
      const original = originals.get(node),
        trimmed = original.trim();
      if (!trimmed) continue;
      const start = original.indexOf(trimmed),
        end = start + trimmed.length;
      node.nodeValue = original.slice(0, start) + t(trimmed) + original.slice(end);
    }
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      if (!attrOriginals.has(el)) attrOriginals.set(el, {});
      const values = attrOriginals.get(el);
      if (!('placeholder' in values)) values.placeholder = el.getAttribute('placeholder') || '';
      el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder || values.placeholder));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      if (!attrOriginals.has(el)) attrOriginals.set(el, {});
      const values = attrOriginals.get(el);
      if (!('aria-label' in values)) values['aria-label'] = el.getAttribute('aria-label') || '';
      el.setAttribute('aria-label', t(el.dataset.i18nAria || values['aria-label']));
    });
    const picker = document.getElementById('languagePicker');
    if (picker) {
      picker.value = current;
      picker.setAttribute('aria-label', t('Язык'));
    }
  }
  function notify() {
    translateDocument();
    window.dispatchEvent(new CustomEvent('techshop:languagechange', { detail: { language: current } }));
  }
  function setLanguage(code) {
    if (!supported.includes(code)) return;
    current = code;
    try {
      localStorage.setItem('ts_lang', code);
    } catch {}
    notify();
  }
  const ready = Promise.all(
    supported.map(async (code) => {
      try {
        const response = await fetch(`/locales/${code}.json`, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`Locale ${code} unavailable`);
        locales[code] = await response.json();
      } catch {
        /* Russian source text remains the fallback. */
      }
    })
  ).then(() => {
    notify();
    return locales;
  });
  window.TechShopI18n = {
    ready,
    getLanguage: () => current,
    setLanguage,
    t,
    translateDocument,
    languageNames
  };
})();
