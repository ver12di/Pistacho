/**
 * Pistacho Cross-Platform App & China-Direct Runtime Bridge
 * - Detects Capacitor iOS (capacitor://localhost) and Android (https://localhost) reliably
 * - Routes all /api/* fetch, XHR, <img> src/srcset, and CSS background-image requests to https://www.pista-cho.com
 * - Persists auth tokens across iOS/Android App restarts (localStorage <-> sessionStorage sync)
 * - Provides offline-safe SVG placeholder (no external placehold.co dependency)
 */
(function (global) {
  'use strict';

  const DEFAULT_PROD_API_ORIGIN = 'https://www.pista-cho.com';
  const NATIVE_AUTH_REDIRECT_URI = 'pistacho://callback';

  function isNativeApp() {
    try {
      if (global.Capacitor && typeof global.Capacitor.isNativePlatform === 'function') {
        if (global.Capacitor.isNativePlatform()) return true;
      }
      const loc = global.location;
      if (!loc) return false;
      const proto = loc.protocol;
      const host = loc.hostname;
      const port = loc.port;
      // iOS Capacitor / Ionic / file scheme
      if (proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:') {
        return true;
      }
      // Android Capacitor default server runs on https://localhost (no custom dev port)
      if ((proto === 'https:' || proto === 'http:') && host === 'localhost' && !port) {
        return true;
      }
      return false;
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

  function resolveApiUrl(urlOrPath) {
    if (typeof urlOrPath !== 'string' || !urlOrPath) return urlOrPath;
    const apiOrigin = getApiOrigin();
    if (!apiOrigin) return urlOrPath;

    if (urlOrPath.startsWith('/api/')) {
      return apiOrigin + urlOrPath;
    }
    try {
      const locOrigin = global.location && global.location.origin;
      if (locOrigin && urlOrPath.startsWith(locOrigin + '/api/')) {
        return apiOrigin + urlOrPath.slice(locOrigin.length);
      }
    } catch (_) {}
    return urlOrPath;
  }

  function resolveSrcSet(srcset) {
    if (typeof srcset !== 'string' || !srcset) return srcset;
    const apiOrigin = getApiOrigin();
    if (!apiOrigin) return srcset;
    return srcset
      .split(',')
      .map(function (entry) {
        const trimmed = entry.trim();
        if (!trimmed) return trimmed;
        const parts = trimmed.split(/\s+/);
        parts[0] = resolveApiUrl(parts[0]);
        return parts.join(' ');
      })
      .join(', ');
  }

  function resolveInlineStyle(styleText) {
    if (typeof styleText !== 'string' || styleText.indexOf('/api/') === -1) return styleText;
    const apiOrigin = getApiOrigin();
    if (!apiOrigin) return styleText;
    return styleText.replace(/url\((['"]?)(\/api\/[^)'"]+)\1\)/g, function (_m, q, p) {
      return 'url(' + q + apiOrigin + p + q + ')';
    });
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

  // 2. Patch fetch() and XHR when running inside Capacitor App so /api/* hits https://www.pista-cho.com
  function patchNetwork() {
    const apiOrigin = getApiOrigin();
    if (!apiOrigin) return;

    if (typeof global.fetch === 'function') {
      const nativeFetch = global.fetch.bind(global);
      global.fetch = function (input, init) {
        try {
          if (typeof input === 'string') {
            input = resolveApiUrl(input);
          } else if (input instanceof URL) {
            if (input.pathname.startsWith('/api/') && input.origin === global.location.origin) {
              input = apiOrigin + input.pathname + input.search;
            }
          } else if (input && typeof input === 'object' && typeof input.url === 'string') {
            const rewritten = resolveApiUrl(input.url);
            if (rewritten !== input.url) {
              input = new Request(rewritten, input);
            }
          }
        } catch (_) {}
        return nativeFetch(input, init);
      };
    }

    if (global.XMLHttpRequest && global.XMLHttpRequest.prototype && global.XMLHttpRequest.prototype.open) {
      const origOpen = global.XMLHttpRequest.prototype.open;
      global.XMLHttpRequest.prototype.open = function (method, url) {
        if (typeof url === 'string') {
          arguments[1] = resolveApiUrl(url);
        }
        return origOpen.apply(this, arguments);
      };
    }
  }

  // 3. Rewrite <img src="/api/...">, srcset, and background-image url('/api/...') in Capacitor App
  function patchDomMedia() {
    const apiOrigin = getApiOrigin();
    if (!apiOrigin || !global.document) return;

    function rewriteNode(node) {
      if (!node || node.nodeType !== 1) return;
      if (node.hasAttribute && node.hasAttribute('src')) {
        const rawSrc = node.getAttribute('src');
        const fixedSrc = resolveApiUrl(rawSrc);
        if (fixedSrc !== rawSrc) node.setAttribute('src', fixedSrc);
      }
      if (node.hasAttribute && node.hasAttribute('srcset')) {
        const rawSrcSet = node.getAttribute('srcset');
        const fixedSrcSet = resolveSrcSet(rawSrcSet);
        if (fixedSrcSet !== rawSrcSet) node.setAttribute('srcset', fixedSrcSet);
      }
      if (node.hasAttribute && node.hasAttribute('style')) {
        const rawStyle = node.getAttribute('style');
        const fixedStyle = resolveInlineStyle(rawStyle);
        if (fixedStyle !== rawStyle) node.setAttribute('style', fixedStyle);
      }
    }

    function rewriteTree(root) {
      if (!root || root.nodeType !== 1) return;
      rewriteNode(root);
      if (root.querySelectorAll) {
        const list = root.querySelectorAll('[src^="/api/"], [srcset*="/api/"], [style*="/api/"]');
        for (let i = 0; i < list.length; i++) {
          rewriteNode(list[i]);
        }
      }
    }

    // Intercept setAttribute for immediate rewriting before browser fetches localhost
    if (global.Element && global.Element.prototype && global.Element.prototype.setAttribute) {
      const origSetAttr = global.Element.prototype.setAttribute;
      global.Element.prototype.setAttribute = function (name, value) {
        if (typeof name === 'string' && typeof value === 'string') {
          const lower = name.toLowerCase();
          if (lower === 'src') value = resolveApiUrl(value);
          else if (lower === 'srcset') value = resolveSrcSet(value);
          else if (lower === 'style') value = resolveInlineStyle(value);
        }
        return origSetAttr.call(this, name, value);
      };
    }

    // Intercept HTMLImageElement.prototype.src property assignments
    if (global.HTMLImageElement && global.HTMLImageElement.prototype) {
      const desc = Object.getOwnPropertyDescriptor(global.HTMLImageElement.prototype, 'src');
      if (desc && desc.set && desc.configurable) {
        Object.defineProperty(global.HTMLImageElement.prototype, 'src', {
          configurable: true,
          enumerable: desc.enumerable,
          get: desc.get,
          set: function (val) {
            return desc.set.call(this, resolveApiUrl(val));
          }
        });
      }
    }

    // Observe innerHTML insertions across all pages
    if (typeof global.MutationObserver === 'function') {
      const observer = new global.MutationObserver(function (mutations) {
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type === 'childList') {
            for (let j = 0; j < m.addedNodes.length; j++) {
              rewriteTree(m.addedNodes[j]);
            }
          } else if (m.type === 'attributes') {
            rewriteNode(m.target);
          }
        }
      });
      observer.observe(global.document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['src', 'srcset', 'style']
      });
    }

    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', function () {
        rewriteTree(global.document.body);
      });
    } else if (global.document.body) {
      rewriteTree(global.document.body);
    }
  }

  // 4. Offline-safe Quiet Luxury SVG placeholder (eliminates external placehold.co requests)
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

  // 5. Native Deep Link OAuth Handler (pistacho://callback?code=...)
  function bindNativeDeepLink() {
    if (!isNativeApp()) return;
    function attach() {
      const appPlugin = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.App;
      if (!appPlugin || typeof appPlugin.addListener !== 'function') return false;
      if (global.__pistachoDeepLinkBound) return true;
      global.__pistachoDeepLinkBound = true;
      appPlugin.addListener('appUrlOpen', function (event) {
        try {
          const urlStr = event && event.url;
          if (!urlStr || !urlStr.startsWith('pistacho://callback')) return;
          const browserPlugin = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.Browser;
          if (browserPlugin && typeof browserPlugin.close === 'function') {
            browserPlugin.close().catch(function () {});
          }
          const parsed = new URL(urlStr);
          const code = parsed.searchParams.get('code');
          if (code) {
            const target = new URL('/index.html', global.location.origin);
            target.searchParams.set('code', code);
            global.location.href = target.toString();
          } else {
            // Logout callback or return without code
            global.location.href = new URL('/index.html', global.location.origin).toString();
          }
        } catch (err) {
          console.error('[app-bridge] Failed to handle appUrlOpen:', err);
        }
      });
      return true;
    }

    if (!attach()) {
      global.addEventListener('DOMContentLoaded', attach);
      setTimeout(attach, 300);
      setTimeout(attach, 1000);
    }
  }

  hydrateAuthStorage();
  patchNetwork();
  patchDomMedia();
  bindNativeDeepLink();

  if (isNativeApp() && global.document && global.document.documentElement) {
    global.document.documentElement.classList.add('is-native-app');
  }

  global.PistachoApp = {
    isNativeApp: isNativeApp,
    getApiOrigin: getApiOrigin,
    resolveApiUrl: resolveApiUrl,
    resolveImageUrl: resolveApiUrl,
    getAuthRedirectUri: function (webFallback) {
      return isNativeApp() ? NATIVE_AUTH_REDIRECT_URI : (webFallback || global.location.origin);
    },
    openAuthUrl: function (url) {
      const browserPlugin = isNativeApp() && global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.Browser;
      if (browserPlugin && typeof browserPlugin.open === 'function') {
        browserPlugin.open({ url: url }).catch(function () {
          global.location.href = url;
        });
      } else {
        global.location.href = url;
      }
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
