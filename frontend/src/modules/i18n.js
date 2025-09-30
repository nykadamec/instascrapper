(function() {
  // NOTE: Minimal custom i18n loader. Default language is English.
  const state = { lang: 'en', dict: {} };

  function getNested(obj, path) {
    try {
      return path.split('.').reduce((o, k) => (o && o[k] != null ? o[k] : undefined), obj);
    } catch (_) {
      return undefined;
    }
  }

  function format(str, params) {
    if (!params || typeof str !== 'string') return str;
    return str.replace(/\{\{(\w+)\}\}/g, function(_, k) {
      return Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : '';
    });
  }

  async function loadTranslations(lang) {
    try {
      state.lang = lang || 'en';
      const res = await fetch(`/src/locales/${state.lang}.json`, { cache: 'no-store' });
      state.dict = await res.json();
    } catch (err) {
      // FIXME: If loading fails, keep empty dict and log an error
      console.error('Error: Failed to load translations', err);
      state.dict = {};
    }
  }

  function t(key, params) {
    const val = getNested(state.dict, key);
    return typeof val === 'string' ? format(val, params) : key;
  }

  function applyTranslations(root) {
    var scope = root || document;
    // Translate element text
    Array.prototype.forEach.call(scope.querySelectorAll('[data-i18n]'), function(el) {
      var key = el.getAttribute('data-i18n');
      if (!key) return;
      var text = t(key);
      if (typeof text === 'string') {
        el.textContent = text;
      }
    });
    // Translate attributes (e.g., placeholder, title, aria-label)
    Array.prototype.forEach.call(scope.querySelectorAll('[data-i18n-attr]'), function(el) {
      var attrMap = el.getAttribute('data-i18n-attr');
      if (!attrMap) return;
      attrMap.split(',').forEach(function(pair) {
        var parts = pair.split(':');
        if (parts.length !== 2) return;
        var attr = parts[0].trim();
        var key = parts[1].trim();
        var val = t(key);
        if (attr && typeof val === 'string') {
          el.setAttribute(attr, val);
        }
      });
    });
  }

  // Expose globally
  window.i18n = { loadTranslations: loadTranslations, t: t, applyTranslations: applyTranslations };
  window.t = t;

  // Auto-load EN on DOMContentLoaded
  document.addEventListener('DOMContentLoaded', function() {
    loadTranslations('en').then(function() {
      applyTranslations(document);
    });
  });
})();



