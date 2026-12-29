/**
 * Global Cloudflare Pages Functions Middleware
 * Adds CORS & OPTIONS preflight support for Capacitor iOS/Android Apps
 * (capacitor://localhost, https://localhost, http://localhost) and custom domains.
 */
const ALLOWED_ORIGINS = new Set([
  'https://pista-cho.com',
  'https://www.pista-cho.com',
  'https://api.pista-cho.com',
  'capacitor://localhost',
  'ionic://localhost',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://localhost:8080'
]);

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  if (origin.endsWith('.pista-cho.com') || origin.endsWith('.pistacho-3xl.pages.dev')) {
    return true;
  }
  return false;
}

function buildCorsHeaders(origin) {
  const headers = new Headers();
  if (isAllowedOrigin(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  } else {
    headers.set('Access-Control-Allow-Origin', '*');
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept, X-Requested-With');
  headers.set('Access-Control-Max-Age', '86400');
  return headers;
}

export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);

  // Only apply API CORS handling to /api/* routes
  if (!url.pathname.startsWith('/api/')) {
    return next();
  }

  const origin = request.headers.get('Origin') || '';

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: buildCorsHeaders(origin)
    });
  }

  const response = await next();
  const newHeaders = new Headers(response.headers);
  const corsHeaders = buildCorsHeaders(origin);
  corsHeaders.forEach((value, key) => {
    if (!newHeaders.has(key)) {
      newHeaders.set(key, value);
    }
  });

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders
  });
}
