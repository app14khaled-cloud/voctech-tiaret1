/**
 * قالب Cloudflare Worker مجاني — كوكيز الجهاز الموقّعة من الخادم (نمط django-device-cookies)
 * يستخدم HMAC-SHA256 + HttpOnly + Secure + SameSite=Strict
 * ملاحظة: المتصفح وحده على GitHub Pages لا يستطيع فرض HttpOnly؛ لذلك هذا القالب لمن أراد نقله لخادم لاحقاً.
 * ضع المفتاح السري في إعدادات Worker: env.COOKIE_SECRET (لا تضعه أبداً في الواجهة الأمامية).
 */
export default {
  async fetch(request, env) {
    const cookieHeader = request.headers.get('Cookie') || '';
    const m = cookieHeader.match(/dev_cookie=([^;]+)/);
    const enc = new TextEncoder();

    async function sign(payload) {
      const key = await crypto.subtle.importKey(
        'raw', enc.encode(env.COOKIE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
      );
      const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
      return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    let devId = crypto.randomUUID();
    let setCookie = true;
    if (m) {
      const [idPart, sigPart] = decodeURIComponent(m[1]).split('.');
      if (idPart && sigPart && (await sign(idPart)) === sigPart) {
        devId = idPart;
        setCookie = false;
      }
    }

    const res = new Response(JSON.stringify({ deviceBound: true, deviceRef: devId.slice(0, 8) }), {
      headers: { 'Content-Type': 'application/json' }
    });
    if (setCookie) {
      const sig = await sign(devId);
      res.headers.append(
        'Set-Cookie',
        `dev_cookie=${encodeURIComponent(devId + '.' + sig)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Strict`
      );
    }
    return res;
  }
};
