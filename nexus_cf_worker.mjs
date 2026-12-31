/* nexus_cf_worker.mjs — V28.0 OMEGA_UNIFIED: REAL RS256 JWKS + MFA Verification */
const PROJECT_ID = 'voctech-tiaret';
const OWNER_EMAIL = 'app14khaled@gmail.com';
const EXPECTED_ISS = `https://securetoken.google.com/${PROJECT_ID}`;
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let _jwksCache = { keys: null, exp: 0 };

function b64urlToBytes(part) {
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64urlToJson(part) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));
}

async function getGoogleJwks() {
  const now = Date.now();
  if (_jwksCache.keys && _jwksCache.exp > now) return _jwksCache.keys;
  const resp = await fetch(JWKS_URL);
  if (!resp.ok) throw new Error('jwks_fetch_failed');
  const data = await resp.json();
  const cc = resp.headers.get('Cache-Control') || '';
  const m = cc.match(/max-age=(\d+)/);
  const ttlMs = m ? Math.min(Number(m[1]) * 1000, 3600000) : 1800000;
  _jwksCache = { keys: data.keys || [], exp: now + ttlMs };
  return _jwksCache.keys;
}

async function verifyFirebaseMfaJwt(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return { ok: false, error: 'malformed_jwt' };
  const header = b64urlToJson(parts[0]);
  const claims = b64urlToJson(parts[1]);
  if (header.alg !== 'RS256' || !header.kid) return { ok: false, error: 'invalid_alg' };

  const jwks = await getGoogleJwks();
  const jwk = jwks.find(k => k.kid === header.kid);
  if (!jwk) return { ok: false, error: 'unknown_kid' };

  const pubKey = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']
  );
  const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const sigBytes = b64urlToBytes(parts[2]);
  const validSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pubKey, sigBytes, signedData);
  if (!validSig) return { ok: false, error: 'invalid_signature' };

  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== EXPECTED_ISS) return { ok: false, error: 'bad_iss' };
  if (claims.aud !== PROJECT_ID) return { ok: false, error: 'bad_aud' };
  if (!claims.exp || claims.exp <= now) return { ok: false, error: 'expired' };
  if (claims.iat && claims.iat > now + 300) return { ok: false, error: 'future_iat' };
  if (claims.email !== OWNER_EMAIL) return { ok: false, error: 'not_owner' };
  if (claims.email_verified !== true) return { ok: false, error: 'email_unverified' };
  if (!claims.firebase || claims.firebase.sign_in_second_factor == null) {
    return { ok: false, error: 'mfa_required' };
  }
  return { ok: true, uid: claims.user_id || claims.sub, factor: claims.firebase.sign_in_second_factor };
}

function addSecHeaders(resp) {
  const h = new Headers(resp.headers);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  h.set('Referrer-Policy', 'no-referrer');
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      return addSecHeaders(new Response(JSON.stringify({ ok: true, version: 'V28.0', verifier: 'RS256_JWKS_MFA' }), {
        headers: { 'Content-Type': 'application/json' }
      }));
    }
    if (url.pathname.startsWith('/api/private/')) {
      const auth = request.headers.get('Authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!token) {
        return addSecHeaders(new Response(JSON.stringify({ ok: false, error: 'missing_bearer_token' }), {
          status: 401, headers: { 'Content-Type': 'application/json' }
        }));
      }
      try {
        const res = await verifyFirebaseMfaJwt(token);
        if (!res.ok) {
          return addSecHeaders(new Response(JSON.stringify(res), {
            status: 403, headers: { 'Content-Type': 'application/json' }
          }));
        }
        return addSecHeaders(new Response(JSON.stringify({ ok: true, uid: res.uid, mfa: res.factor }), {
          headers: { 'Content-Type': 'application/json' }
        }));
      } catch {
        return addSecHeaders(new Response(JSON.stringify({ ok: false, error: 'verification_error' }), {
          status: 500, headers: { 'Content-Type': 'application/json' }
        }));
      }
    }
    if (env && env.ASSETS) return addSecHeaders(await env.ASSETS.fetch(request));
    return addSecHeaders(new Response('Nexus CF Worker V28.0 RS256+MFA active', { status: 200 }));
  }
};
