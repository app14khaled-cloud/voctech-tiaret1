/* nexus_cf_worker.mjs — بوابة تحقق Firebase MFA خادمية لـ Cloudflare Workers (مجانية دون Visa) */
const PROJECT_ID = 'voctech-tiaret';
const OWNER_EMAIL = 'app14khaled@gmail.com';
const EXPECTED_ISS = `https://securetoken.google.com/${PROJECT_ID}`;

function b64urlToJson(part) {
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  return JSON.parse(atob(b64));
}

function addSecHeaders(resp) {
  const h = new Headers(resp.headers);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  h.set('Referrer-Policy', 'no-referrer');
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      return addSecHeaders(new Response(JSON.stringify({ ok: true, worker: 'nexus_cf_mfa_gate' }), {
        headers: { 'Content-Type': 'application/json' }
      }));
    }
    if (url.pathname.startsWith('/api/private/')) {
      const auth = request.headers.get('Authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!token) {
        return addSecHeaders(new Response(JSON.stringify({ ok: false, error: 'missing_bearer_token' }), { status: 401 }));
      }
      // NOTE: In production, verify the RS256 signature against Google's JWKS:
      // https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com
      const parts = token.split('.');
      if (parts.length !== 3) {
        return addSecHeaders(new Response(JSON.stringify({ ok: false, error: 'malformed_jwt' }), { status: 401 }));
      }
      const claims = b64urlToJson(parts[1]);
      const now = Math.floor(Date.now() / 1000);
      const ok =
        claims.iss === EXPECTED_ISS &&
        claims.aud === PROJECT_ID &&
        claims.exp > now &&
        claims.email === OWNER_EMAIL &&
        claims.email_verified === true &&
        claims.firebase && claims.firebase.sign_in_second_factor != null;
      if (!ok) {
        return addSecHeaders(new Response(JSON.stringify({ ok: false, error: 'mfa_owner_required' }), { status: 403 }));
      }
      return addSecHeaders(new Response(JSON.stringify({ ok: true, uid: claims.user_id, mfa: true }), {
        headers: { 'Content-Type': 'application/json' }
      }));
    }
    // Proxy static assets from Pages binding if configured
    if (env && env.ASSETS) return addSecHeaders(await env.ASSETS.fetch(request));
    return addSecHeaders(new Response('Nexus CF Worker active', { status: 200 }));
  }
};
