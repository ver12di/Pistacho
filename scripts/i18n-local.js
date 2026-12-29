/**
 * Pistacho Self-Hosted i18n Runtime (Zero CDN / China-Direct / Capacitor Offline Ready)
 * Drop-in compatible with i18next + i18nextHttpBackend + i18nextBrowserLanguageDetector
 * used across Pistacho pages.
 */
(function (global) {
  'use strict';

  const SUPPORTED_LANGS = ['zh', 'en', 'es'];

  function normalizeLang(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const base = raw.trim().toLowerCase().split(/[-_]/)[0];
    return SUPPORTED_LANGS.includes(base) ? base : null;
  }

  function getNested(obj, path) {
    if (!obj || !path) return undefined;
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length; i++) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function interpolate(str, options) {
    if (typeof str !== 'string' || !options) return str;
    return str.replace(/\{\{\s*([^}\s]+)\s*\}\}/g, function (_, key) {
      if (Object.prototype.hasOwnProperty.call(options, key) && options[key] !== undefined && options[key] !== null) {
        return String(options[key]);
      }
      return '';
    });
  }

  function detectLanguage(options) {
    try {
      const params = new URLSearchParams(global.location.search || '');
      const fromQuery = normalizeLang(params.get('lang') || params.get('lng'));
      if (fromQuery) return fromQuery;
    } catch (_) {}

    try {
      const segs = (global.location.pathname || '').split('/').filter(Boolean);
      if (segs.length) {
        const fromPath = normalizeLang(segs[0]);
        if (fromPath) return fromPath;
      }
    } catch (_) {}

    try {
      const stored = normalizeLang(localStorage.getItem('i18nextLng'));
      if (stored) return stored;
    } catch (_) {}

    try {
      const navLang = normalizeLang(navigator.language || (navigator.languages && navigator.languages[0]));
      if (navLang) return navLang;
    } catch (_) {}

    return normalizeLang(options && options.fallbackLng) || 'zh';
  }

  const store = {};
  const listeners = {};

  function emit(event, payload) {
    const list = listeners[event];
    if (!list) return;
    list.forEach(function (fn) {
      try { fn(payload); } catch (e) { console.warn('[i18n-local] listener error:', e); }
    });
  }

  async function loadLanguage(lng, loadPath) {
    const norm = normalizeLang(lng) || 'zh';
    if (store[norm]) return store[norm];
    const template = loadPath || '/locales/{{lng}}.json';
    const url = template.replace('{{lng}}', norm);
    const res = await fetch(url, { cache: 'default' });
    if (!res.ok) throw new Error('Failed to load locale ' + norm + ': HTTP ' + res.status);
    const data = await res.json();
    store[norm] = data;
    return data;
  }

  const i18nextLocal = {
    isInitialized: false,
    language: 'zh',
    resolvedLanguage: 'zh',
    options: { fallbackLng: 'zh', backend: { loadPath: '/locales/{{lng}}.json' } },

    use: function () {
      return this;
    },

    on: function (event, fn) {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(fn);
      return this;
    },

    off: function (event, fn) {
      if (!listeners[event]) return this;
      listeners[event] = listeners[event].filter(function (f) { return f !== fn; });
      return this;
    },

    init: async function (opts, callback) {
      this.options = Object.assign({ fallbackLng: 'zh', backend: { loadPath: '/locales/{{lng}}.json' } }, opts || {});
      const fallback = normalizeLang(
        Array.isArray(this.options.fallbackLng) ? this.options.fallbackLng[0] : this.options.fallbackLng
      ) || 'zh';
      const target = normalizeLang(this.options.lng) || detectLanguage(this.options) || fallback;
      const loadPath = (this.options.backend && this.options.backend.loadPath) || '/locales/{{lng}}.json';

      try {
        await loadLanguage(target, loadPath);
        if (target !== fallback) {
          loadLanguage(fallback, loadPath).catch(function () {});
        }
        this.language = target;
        this.resolvedLanguage = target;
        this.isInitialized = true;
        try { localStorage.setItem('i18nextLng', target); } catch (_) {}
        emit('initialized', this.options);
        if (typeof callback === 'function') callback(null, this.t.bind(this));
        return this.t.bind(this);
      } catch (err) {
        if (target !== fallback) {
          try {
            await loadLanguage(fallback, loadPath);
            this.language = fallback;
            this.resolvedLanguage = fallback;
            this.isInitialized = true;
            if (typeof callback === 'function') callback(null, this.t.bind(this));
            return this.t.bind(this);
          } catch (fallbackErr) {
            if (typeof callback === 'function') callback(fallbackErr);
            throw fallbackErr;
          }
        }
        if (typeof callback === 'function') callback(err);
        throw err;
      }
    },

    changeLanguage: async function (lng, callback) {
      const target = normalizeLang(lng) || 'zh';
      const loadPath = (this.options.backend && this.options.backend.loadPath) || '/locales/{{lng}}.json';
      await loadLanguage(target, loadPath);
      this.language = target;
      this.resolvedLanguage = target;
      try { localStorage.setItem('i18nextLng', target); } catch (_) {}
      emit('languageChanged', target);
      if (typeof callback === 'function') callback(null, this.t.bind(this));
      return this.t.bind(this);
    },

    t: function (key, options) {
      if (!key) return '';
      const opts = typeof options === 'string' ? { defaultValue: options } : (options || {});
      const fallback = normalizeLang(
        Array.isArray(this.options.fallbackLng) ? this.options.fallbackLng[0] : this.options.fallbackLng
      ) || 'zh';
      const lng = normalizeLang(opts.lng) || this.resolvedLanguage || this.language || fallback;

      let val = getNested(store[lng], key);
      if (val === undefined && lng !== fallback) {
        val = getNested(store[fallback], key);
      }
      if (val === undefined) {
        val = opts.defaultValue !== undefined ? opts.defaultValue : key;
      }
      if (typeof val === 'string') {
        return interpolate(val, opts);
      }
      return val;
    },

    exists: function (key, options) {
      const opts = options || {};
      const lng = normalizeLang(opts.lng) || this.resolvedLanguage || this.language || 'zh';
      return getNested(store[lng], key) !== undefined;
    },

    getResourceBundle: function (lng) {
      return store[normalizeLang(lng) || 'zh'] || {};
    }
  };

  global.i18next = i18nextLocal;
  global.i18nextHttpBackend = { type: 'backend', init: function () {} };
  global.i18nextBrowserLanguageDetector = { type: 'languageDetector', init: function () {} };
})(window);
