/**
 * Public App Bootstrap Config Endpoint
 * GET /api/app-config
 * Returns non-sensitive runtime config for Web, iOS, and Android Capacitor Apps.
 */
export async function onRequestGet(context) {
  const { env } = context;
  const config = {
    appName: 'Pistacho',
    apiVersion: '2.0',
    theme: 'quiet-luxury-ivory',
    authingIssuer: env.AUTHING_ISSUER || 'https://xfvu647mcdbk-demo.authing.cn',
    authingAppId: env.AUTHING_APP_ID || '',
    supportedLanguages: ['zh', 'en', 'es'],
    features: {
      chinaDirectMode: true,
      wechatShareCard: true,
      appleSignInReady: true
    }
  };

  return new Response(JSON.stringify(config), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
