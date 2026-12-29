/**
 * Pistacho Cross-Platform App & China-Direct Runtime Bridge
 * - Transparently routes /api/* calls to configured production API origin inside Capacitor iOS/Android Apps
 * - Persists auth tokens across iOS/Android App restarts (localStorage <-> sessionStorage sync)
 * - Provides offline-safe SVG placeholder (no external placehold.co dependency)
 * - Exposes safe-area & native platform helpers
 */
(function (global) {
  'use strict';

  const DEFAULT_PROD_API_ORIGIN = 'https://pista-cho.com';

  function isNativeApp() {
    try {
      if (global.Capacitor && typeof global.Capacitor.isNativePlatform === 'function') {
        return !!global.Capacitor.isNativePlatform();
      }
      const proto = global.location && global.location.protocol;
      return proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:';
    } catch (_) {
      return false;
    }
  }

  function getApiOrigin() {
    try {
      if (global.PISTACHO_API_ORIGIN) return String(global.PISTACHO_API_ORIGIN).replace(/\/$/, '');
      const override = localStorage.getItem('pistacho_api_origin');
      if (override) return override.replace(/\/$/, '');
    } catch (_) {}

    if (isNativeApp()) {
      return DEFAULT_PROD_API_ORIGIN;
    }
    return '';
  }

  // 1. Sync auth session across localStorage <-> sessionStorage so App users stay logged in
  function hydrateAuthStorage() {
    try {
      const keys = ['accessToken', 'userInfo'];
      keys.forEach(function (k) {
        const sVal = sessionStorage.getItem(k);
        const lVal = localStorage.getItem('pistacho_' + k);
        if (!sVal && lVal) {
          sessionStorage.setItem(k, lVal);
        } else if (sVal && !lVal) {
          localStorage.setItem('pistacho_' + k, sVal);
        }
      });

      const origSet = sessionStorage.setItem.bind(sessionStorage);
      const origRemove = sessionStorage.removeItem.bind(sessionStorage);
      sessionStorage.setItem = function (k, v) {
        origSet(k, v);
        if (k === 'accessToken' || k === 'userInfo') {
          try { localStorage.setItem('pistacho_' + k, v); } catch (_) {}
        }
      };
      sessionStorage.removeItem = function (k) {
        origRemove(k);
        if (k === 'accessToken' || k === 'userInfo') {
          try { localStorage.removeItem('pistacho_' + k); } catch (_) {}
        }
      };
    } catch (_) {}
  }

  // 2. Patch fetch() when running inside Capacitor App so relative /api/* paths hit Cloudflare API cleanly
  function patchApiFetch() {
    const apiOrigin = getApiOrigin();
    if (!apiOrigin || typeof global.fetch !== 'function') return;

    const nativeFetch = global.fetch.bind(global);
    global.fetch = function (input, init) {
      try {
        if (typeof input === 'string' && input.startsWith('/api/')) {
          input = apiOrigin + input;
        } else if (input instanceof URL && input.pathname.startsWith('/api/') && input.origin === global.location.origin) {
          input = apiOrigin + input.pathname + input.search;
        } else if (input && typeof input === 'object' && typeof input.url === 'string') {
          const parsed = new URL(input.url);
          if (parsed.pathname.startsWith('/api/') && parsed.origin === global.location.origin) {
            input = new Request(apiOrigin + parsed.pathname + parsed.search, input);
          }
        }
      } catch (_) {}
      return nativeFetch(input, init);
    };
  }

  // 3. Offline-safe Quiet Luxury SVG placeholder (eliminates external placehold.co requests)
  function createPlaceholderSvg(label) {
    const safeLabel = String(label || 'PISTACHO').slice(0, 24).replace(/[<>&"']/g, '');
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">' +
      '<rect width="600" height="800" fill="#F1EDE5"/>' +
      '<rect x="24" y="24" width="552" height="752" fill="none" stroke="#D8CFC0" stroke-width="2"/>' +
      '<text x="300" y="385" text-anchor="middle" fill="#8E703E" font-family="Georgia,serif" font-size="28" letter-spacing="8">PISTACHO</text>' +
      '<text x="300" y="425" text-anchor="middle" fill="#6E6A63" font-family="sans-serif" font-size="18">' + safeLabel + '</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  hydrateAuthStorage();
  patchApiFetch();

  if (isNativeApp() && global.document && global.document.documentElement) {
    global.document.documentElement.classList.add('is-native-app');
  }

  global.PistachoApp = {
    isNativeApp: isNativeApp,
    getApiOrigin: getApiOrigin,
    resolveApiUrl: function (path) {
      const origin = getApiOrigin();
      if (origin && typeof path === 'string' && path.startsWith('/')) {
        return origin + path;
      }
      return path;
    },
    getPlaceholderImage: createPlaceholderSvg,
    clearAuth: function () {
      try {
        sessionStorage.removeItem('accessToken');
        sessionStorage.removeItem('userInfo');
        localStorage.removeItem('pistacho_accessToken');
        localStorage.removeItem('pistacho_userInfo');
      } catch (_) {}
    }
  };
})(window);
