#!/usr/bin/env python3
"""
منظومة النجوم 3D — خادم التحقق الحقيقي المرجعي (star_auth_server.py) — V17.2 SECFIX
==================================================================================
مرجع عملي للتحقق خارج المتصفح (Server-Side) باستخدام مكتبة Python القياسية فقط:
- تسجيل دخول المالك بكلمة مرور مجزّأة (PBKDF2-HMAC-SHA256) عبر متغيرات البيئة فقط
- تحقق RFC 6238 TOTP (2FA) على الخادم مع منع إعادة استخدام نفس الرمز (Replay Protection)
- توليد تحدٍّ عشوائي أحادي الاستخدام لـ WebAuthn ينتهي خلال 60 ثانية
- إصدار جلسة موقّعة بـ HMAC-SHA256 داخل Cookie (HttpOnly; Secure; SameSite=Strict)

تشغيل محلي للتجربة:
  export STAR_OWNER_EMAIL="you@example.com"
  export STAR_OWNER_PASS_HASH="<pbkdf2_sha256_hex>"
  export STAR_TOTP_SECRET_B32="<BASE32_SECRET>"
  export STAR_SESSION_SECRET="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
  python3 star_auth_server.py

ملاحظة أمنية مهمة:
للتحقق الكامل من توقيع WebAuthn COSE/ECDSA على الإنتاج، ثبّت حزمة `webauthn`
(py_webauthn) أو استخدم Firebase Auth + TOTP MFA أو Cloudflare Access.
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import struct
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

SESSION_TTL_SEC = 3600
CHALLENGE_TTL_SEC = 60

_CHALLENGES = {}        # challenge_b64 -> expiry_ts
_USED_TOTP_STEPS = set()  # (email, step_index)


def _env_required(name: str) -> str:
    val = os.environ.get(name, "").strip()
    if not val:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return val


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 310_000)
    return base64.b64encode(salt + dk).decode("ascii")


def verify_password(password: str, stored_b64: str) -> bool:
    raw = base64.b64decode(stored_b64.encode("ascii"))
    salt, expected = raw[:16], raw[16:]
    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 310_000)
    return hmac.compare_digest(actual, expected)


def _totp_at(secret_b32: str, step: int) -> str:
    pad = "=" * ((8 - len(secret_b32) % 8) % 8)
    key = base64.b32decode((secret_b32.upper() + pad).encode("ascii"))
    msg = struct.pack(">Q", step)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    off = digest[-1] & 0x0F
    code = (struct.unpack(">I", digest[off:off + 4])[0] & 0x7FFFFFFF) % 1_000_000
    return f"{code:06d}"


def verify_totp_strict(email: str, secret_b32: str, code: str, window: int = 1) -> bool:
    clean = code.strip()
    if not (len(clean) == 6 and clean.isdigit()):
        return False
    now_step = int(time.time() // 30)
    for delta in range(-window, window + 1):
        step = now_step + delta
        if (email, step) in _USED_TOTP_STEPS:
            continue
        if hmac.compare_digest(_totp_at(secret_b32, step), clean):
            _USED_TOTP_STEPS.add((email, step))
            return True
    return False


def issue_session_token(email: str, secret: str) -> str:
    exp = int(time.time()) + SESSION_TTL_SEC
    payload = f"{email}|{exp}|{secrets.token_hex(8)}"
    sig = hmac.new(secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}|{sig}"


def verify_session_token(token: str, secret: str) -> bool:
    parts = token.split("|")
    if len(parts) != 4:
        return False
    email, exp_s, nonce, sig = parts
    try:
        if int(exp_s) < int(time.time()):
            return False
    except ValueError:
        return False
    payload = f"{email}|{exp_s}|{nonce}"
    expected = hmac.new(secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig)


def create_challenge() -> str:
    now = time.time()
    for k, exp in list(_CHALLENGES.items()):
        if exp < now:
            _CHALLENGES.pop(k, None)
    ch = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode("ascii")
    _CHALLENGES[ch] = now + CHALLENGE_TTL_SEC
    return ch


def consume_challenge(ch: str) -> bool:
    exp = _CHALLENGES.pop(ch, None)
    return bool(exp and exp >= time.time())


class StarAuthHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, body: dict, cookie: str | None = None):
        raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/api/auth/challenge":
            return self._send_json(200, {"challenge": create_challenge(), "ttl": CHALLENGE_TTL_SEC})
        if self.path == "/api/auth/health":
            return self._send_json(200, {"status": "ok", "version": "V17.2-SECFIX"})
        return self._send_json(404, {"error": "not_found"})

    def do_POST(self):
        if self.path != "/api/auth/login":
            return self._send_json(404, {"error": "not_found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            owner_email = _env_required("STAR_OWNER_EMAIL").lower()
            pass_hash = _env_required("STAR_OWNER_PASS_HASH")
            totp_secret = _env_required("STAR_TOTP_SECRET_B32")
            sess_secret = _env_required("STAR_SESSION_SECRET")
        except Exception as exc:
            return self._send_json(500, {"error": str(exc)})

        email = str(body.get("email", "")).strip().lower()
        password = str(body.get("password", ""))
        totp = str(body.get("totp", ""))
        if not hmac.compare_digest(email, owner_email):
            return self._send_json(401, {"error": "invalid_credentials"})
        if not verify_password(password, pass_hash):
            return self._send_json(401, {"error": "invalid_credentials"})
        if not verify_totp_strict(email, totp_secret, totp):
            return self._send_json(401, {"error": "invalid_totp"})

        token = issue_session_token(email, sess_secret)
        cookie = f"star_session={token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age={SESSION_TTL_SEC}"
        return self._send_json(200, {"ok": True, "serverVerified": True}, cookie=cookie)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    print(f"StarAuth server listening on http://127.0.0.1:{port} (put behind HTTPS reverse proxy in production)")
    HTTPServer(("127.0.0.1", port), StarAuthHandler).serve_forever()
