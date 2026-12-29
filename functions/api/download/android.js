/**
 * China-Direct Android APK Download Endpoint
 * Streams downloads/Pistacho-android.apk directly from Cloudflare R2 (PISTACHO_BUCKET)
 * via custom domain pista-cho.com without requiring VPN or GitHub access.
 */
const APK_KEY = 'downloads/Pistacho-android.apk';

export async function onRequestHead(context) {
  const { env } = context;
  if (!env.PISTACHO_BUCKET) {
    return new Response(null, { status: 503 });
  }
  const head = await env.PISTACHO_BUCKET.head(APK_KEY);
  if (!head) {
    return new Response(null, { status: 404 });
  }
  const headers = new Headers();
  headers.set('Content-Type', 'application/vnd.android.package-archive');
  headers.set('Content-Length', String(head.size));
  headers.set('ETag', head.httpEtag);
  if (head.uploaded) {
    headers.set('Last-Modified', head.uploaded.toUTCString());
  }
  headers.set('Cache-Control', 'public, max-age=300');
  return new Response(null, { status: 200, headers });
}

export async function onRequestGet(context) {
  const { env } = context;
  if (!env.PISTACHO_BUCKET) {
    return new Response('R2 storage binding (PISTACHO_BUCKET) is not configured.', { status: 503 });
  }

  const object = await env.PISTACHO_BUCKET.get(APK_KEY);
  if (!object) {
    return new Response(
      'Android APK 尚未上传至 R2 存储（路径：downloads/Pistacho-android.apk）。请先在 GitHub Actions 下载编译好的 Pistacho-android.apk 并上传至 Cloudflare R2。',
      {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      }
    );
  }

  const headers = new Headers();
  headers.set('Content-Type', 'application/vnd.android.package-archive');
  headers.set('Content-Disposition', 'attachment; filename="Pistacho-android.apk"');
  headers.set('Content-Length', String(object.size));
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', 'public, max-age=300');
  return new Response(object.body, { status: 200, headers });
}
