/* النواة الأمنية الموحّدة V5.0 — NIST SP 800-207 + OWASP File Upload + Hash-Chain Audit + Silent Voice */
(function () {
  'use strict';

  const AUDIT_DB = 'solar_audit_vault_v5';
  const AUDIT_STORE = 'events';
  const VAULT_DB = 'solar_vault_archive_v1';
  const VAULT_STORE = 'snapshots';
  const BANNED_KEY = 'solar_banned_devices_v1';
  const GUEST_KEYS = 'solar_guest_keys_v5';
  const LINKS_KEY = 'solar_access_links_v5';
  const OWNER_PASS_KEY = 'solar_sun_owner_pass_hash_v5';
  const TOTP_SECRET_KEY = 'solar_totp_secret_b32_v5';
  const WEBAUTHN_CRED_KEY = 'solar_webauthn_cred_id_v5';
  const SESSION_KEY = 'solar_active_session_v5';
  const PRIVACY_KEY = 'solar_privacy_policy_v5';

  // ---- XSS Safe Escape ----
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---- Crypto helpers ----
  async function sha256Hex(text) {
    const data = new TextEncoder().encode(String(text));
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  async function pbkdf2Hex(password, saltHex, iterations = 120000) {
    const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const salt = new Uint8Array((saltHex.match(/.{2}/g) || []).map(h => parseInt(h, 16)));
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, keyMat, 256);
    return Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function randomHex(bytes = 16) {
    const a = new Uint8Array(bytes);
    crypto.getRandomValues(a);
    return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // ---- V10.0 Device Cookie (Browser-Scoped Black Hole, NOT IP-wide) ----
  const DEV_COOKIE_NAME = 'solar_dev_id';
  const BH_COOKIE_NAME = 'solar_bh_lock';
  const BH_LS_KEY = 'solar_bh_lock_v89';
  const DEV_IDB_NAME = 'solar_device_cookie_db';

  function readCookie(name) {
    try {
      const m = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/([.$?*|{}()\[\]\\\/+^])/g, '\\$1') + '=([^;]*)'));
      return m ? decodeURIComponent(m[1]) : '';
    } catch { return ''; }
  }
  function writeCookie(name, value, maxAgeSec) {
    try {
      const secFlag = (location.protocol === 'https:') ? '; Secure' : '';
      document.cookie = name + '=' + encodeURIComponent(value) + '; path=/; max-age=' + maxAgeSec + '; SameSite=Lax' + secFlag;
    } catch {}
  }
  function deleteCookie(name) {
    try { document.cookie = name + '=; path=/; max-age=0; SameSite=Lax'; } catch {}
  }
  function idbDevOp(mode, key, val) {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(DEV_IDB_NAME, 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          try {
            const db = req.result;
            const tx = db.transaction('kv', mode);
            const st = tx.objectStore('kv');
            const op = mode === 'readwrite' ? (val === null ? st.delete(key) : st.put(val, key)) : st.get(key);
            op.onsuccess = () => resolve(op.result ?? null);
            op.onerror = () => resolve(null);
          } catch { resolve(null); }
        };
      } catch { resolve(null); }
    });
  }

  function getDeviceId() {
    let id = localStorage.getItem('solar_device_id_v5') || readCookie(DEV_COOKIE_NAME);
    if (!id) {
      id = 'DEV-' + randomHex(6).toUpperCase();
    }
    try { localStorage.setItem('solar_device_id_v5', id); } catch {}
    writeCookie(DEV_COOKIE_NAME, id, 31536000); // 1 year
    idbDevOp('readwrite', 'device_id', id);
    return id;
  }

  // Bind Black Hole lock strictly to this browser's Device Cookie (Cookie + localStorage + IndexedDB mirror)
  async function setDeviceBlackHoleLock(durationSec = 120) {
    const id = getDeviceId();
    const until = Date.now() + durationSec * 1000;
    const uaTag = (navigator.userAgent || '').slice(0, 64);
    const sig = (await sha256Hex(id + '|' + until + '|' + uaTag)).slice(0, 24);
    const payload = JSON.stringify({ id, until, sig });
    try { localStorage.setItem(BH_LS_KEY, payload); } catch {}
    writeCookie(BH_COOKIE_NAME, payload, durationSec);
    await idbDevOp('readwrite', 'bh_lock', payload);
    return { id, until, sig };
  }

  async function getDeviceBlackHoleRemainingSec() {
    const id = getDeviceId();
    const uaTag = (navigator.userAgent || '').slice(0, 64);
    const candidates = [
      readCookie(BH_COOKIE_NAME),
      (() => { try { return localStorage.getItem(BH_LS_KEY) || ''; } catch { return ''; } })(),
      await idbDevOp('readonly', 'bh_lock')
    ].filter(Boolean);

    let maxRem = 0;
    for (const raw of candidates) {
      try {
        const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!obj || obj.id !== id || !obj.until || !obj.sig) continue;
        const expected = (await sha256Hex(obj.id + '|' + obj.until + '|' + uaTag)).slice(0, 24);
        if (expected !== obj.sig) continue;
        const rem = Math.ceil((obj.until - Date.now()) / 1000);
        if (rem > maxRem) {
          maxRem = rem;
          // Re-sync missing mirror stores silently
          const s = JSON.stringify(obj);
          writeCookie(BH_COOKIE_NAME, s, rem);
          try { localStorage.setItem(BH_LS_KEY, s); } catch {}
        }
      } catch {}
    }
    if (maxRem <= 0) {
      deleteCookie(BH_COOKIE_NAME);
      try { localStorage.removeItem(BH_LS_KEY); } catch {}
      await idbDevOp('readwrite', 'bh_lock', null);
    }
    return maxRem;
  }

  async function clearDeviceBlackHoleLock() {
    deleteCookie(BH_COOKIE_NAME);
    try { localStorage.removeItem(BH_LS_KEY); } catch {}
    await idbDevOp('readwrite', 'bh_lock', null);
  }

  // ---- Device Ban ----
  function getBannedDevices() {
    try { return JSON.parse(localStorage.getItem(BANNED_KEY) || '[]'); } catch { return []; }
  }
  function isCurrentDeviceBanned() {
    const id = getDeviceId();
    return getBannedDevices().some(d => d.id === id && d.active !== false);
  }
  function banCurrentDevice(reason) {
    const id = getDeviceId();
    const list = getBannedDevices().filter(d => d.id !== id);
    list.unshift({ id, reason: reason || '3 failed attempts (Black Hole)', at: new Date().toISOString(), active: true });
    localStorage.setItem(BANNED_KEY, JSON.stringify(list));
    logAudit('DEVICE_BAN', 'CRITICAL', 'تم حظر الجهاز محلياً: ' + id + ' | ' + (reason || ''));
  }
  function unbanDevice(id) {
    const list = getBannedDevices().map(d => d.id === id ? Object.assign({}, d, { active: false, unbannedAt: new Date().toISOString() }) : d);
    localStorage.setItem(BANNED_KEY, JSON.stringify(list));
    logAudit('DEVICE_UNBAN', 'INFO', 'رفع الحظر عن الجهاز: ' + id);
  }

  // ---- IndexedDB Helpers ----
  function openDB(name, store) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: 'seq', autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  // ---- Immutable Append-Only Hash-Chain Audit Log ----
  async function logAudit(action, severity, detail, target) {
    const entry = {
      at: new Date().toISOString(),
      deviceId: getDeviceId(),
      page: location.pathname.split('/').pop() || 'index.html',
      action: String(action || 'EVENT'),
      severity: String(severity || 'INFO'),
      target: String(target || ''),
      detail: String(detail || '').slice(0, 500),
      prevHash: 'GENESIS'
    };
    try {
      const db = await openDB(AUDIT_DB, AUDIT_STORE);
      const last = await new Promise((resolve) => {
        const tx = db.transaction(AUDIT_STORE, 'readonly');
        const st = tx.objectStore(AUDIT_STORE);
        const cur = st.openCursor(null, 'prev');
        cur.onsuccess = () => resolve(cur.result ? cur.result.value : null);
        cur.onerror = () => resolve(null);
      });
      if (last && last.hash) entry.prevHash = last.hash;
      entry.hash = await sha256Hex(JSON.stringify(entry));
      await new Promise((resolve, reject) => {
        const tx = db.transaction(AUDIT_STORE, 'readwrite');
        tx.objectStore(AUDIT_STORE).add(entry);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Fallback bounded mirror in localStorage
      try {
        const arr = JSON.parse(localStorage.getItem('solar_audit_fallback_v5') || '[]');
        if (arr.length && arr[0].hash) entry.prevHash = arr[0].hash;
        entry.hash = await sha256Hex(JSON.stringify(entry));
        arr.unshift(entry);
        localStorage.setItem('solar_audit_fallback_v5', JSON.stringify(arr.slice(0, 150)));
      } catch {}
    }
    return entry;
  }

  async function getAuditLogs(limit = 300) {
    try {
      const db = await openDB(AUDIT_DB, AUDIT_STORE);
      const rows = await new Promise((resolve) => {
        const tx = db.transaction(AUDIT_STORE, 'readonly');
        const req = tx.objectStore(AUDIT_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
      db.close();
      return rows.slice(-limit).reverse();
    } catch {
      try { return JSON.parse(localStorage.getItem('solar_audit_fallback_v5') || '[]'); } catch { return []; }
    }
  }

  async function verifyAuditChain() {
    const rowsDesc = await getAuditLogs(5000);
    const rows = rowsDesc.slice().reverse();
    let prev = 'GENESIS';
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.prevHash !== prev) return { ok: false, brokenAt: r.seq || i + 1, count: rows.length };
      const copy = Object.assign({}, r);
      const savedHash = copy.hash;
      delete copy.hash;
      delete copy.seq;
      const calc = await sha256Hex(JSON.stringify(copy));
      if (calc !== savedHash) return { ok: false, brokenAt: r.seq || i + 1, count: rows.length };
      prev = savedHash;
    }
    return { ok: true, count: rows.length };
  }

  // ---- Permanent Phone Archive Vault (solar_vault_archive_v1) ----
  async function saveVaultSnapshot(planetId, label, payload) {
    const db = await openDB(VAULT_DB, VAULT_STORE);
    const rec = { planetId, label, at: new Date().toISOString(), payload };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(VAULT_STORE, 'readwrite');
      tx.objectStore(VAULT_STORE).add(rec);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    await logAudit('VAULT_SNAPSHOT', 'INFO', 'حفظ نسخة أرشيفية دائمة للكوكب: ' + label, planetId);
    return rec;
  }

  async function listVaultSnapshots() {
    try {
      const db = await openDB(VAULT_DB, VAULT_STORE);
      const rows = await new Promise((resolve) => {
        const tx = db.transaction(VAULT_STORE, 'readonly');
        const req = tx.objectStore(VAULT_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
      db.close();
      return rows.reverse();
    } catch { return []; }
  }

  // ---- WebAuthn / Passkey (Platform Biometric) ----
  function isWebAuthnSupported() {
    return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
  }
  function _toB64Url(bytes) {
    let s = '';
    const u8 = new Uint8Array(bytes);
    for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function _fromB64Url(b64u) {
    const pad = '='.repeat((4 - (b64u.length % 4)) % 4);
    const b64 = (b64u + pad).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  }
  const WEBAUTHN_META_KEY = 'solar_webauthn_meta_v17_2';
  async function registerBiometric(label) {
    if (!hasOwnerSession()) {
      return { ok: false, error: 'مرفوض: تسجيل البصمة يتطلب جلسة مالك موثّقة أولاً.' };
    }
    if (!isWebAuthnSupported()) return { ok: false, error: 'المتصفح أو الجهاز لا يدعم WebAuthn حالياً.' };
    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const userId = new Uint8Array(16);
      crypto.getRandomValues(userId);
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'منظومة النجوم — خالد' },
          user: { id: userId, name: label || 'owner-khaled', displayName: 'خالد (المالك)' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
          timeout: 60000
        }
      });
      const b64 = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
      localStorage.setItem(WEBAUTHN_CRED_KEY, b64);
      let pubKeyB64 = '';
      if (cred.response && typeof cred.response.getPublicKey === 'function') {
        const pk = cred.response.getPublicKey();
        if (pk) pubKeyB64 = _toB64Url(pk);
      }
      localStorage.setItem(WEBAUTHN_META_KEY, JSON.stringify({
        credIdB64: b64,
        origin: location.origin,
        rpId: location.hostname || '',
        pubKeySpkiB64Url: pubKeyB64,
        createdAt: new Date().toISOString(),
        serverVerified: false
      }));
      await logAudit('WEBAUTHN_REGISTER', 'INFO', 'تم تسجيل مفتاح WebAuthn محلياً (غير موثّق خادمياً بعد)');
      return { ok: true, id: b64, serverVerified: false };
    } catch (err) {
      await logAudit('WEBAUTHN_FAIL', 'WARN', 'فشل تسجيل البصمة: ' + (err && err.message || err));
      return { ok: false, error: (err && err.message) || 'تم إلغاء عملية البصمة' };
    }
  }
  async function verifyBiometric(serverVerifyEndpoint) {
    if (!hasOwnerSession()) {
      return { ok: false, error: 'مرفوض: يلزم تسجيل الدخول كمالك من البوابة أولاً.' };
    }
    const saved = localStorage.getItem(WEBAUTHN_CRED_KEY);
    if (!saved) return { ok: false, error: 'لم يُسجَّل مفتاح بصمة لهذا الجهاز. التسجيل متاح للمالك بعد الدخول فقط.' };
    if (!isWebAuthnSupported()) return { ok: false, error: 'المتصفح لا يدعم WebAuthn.' };
    try {
      const rawId = Uint8Array.from(atob(saved), c => c.charCodeAt(0));
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const expectedChallenge = _toB64Url(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: { challenge, allowCredentials: [{ id: rawId, type: 'public-key' }], userVerification: 'required', timeout: 60000 }
      });
      if (!assertion || !assertion.response || !assertion.response.clientDataJSON || !assertion.response.authenticatorData || !assertion.response.signature) {
        return { ok: false, error: 'استجابة WebAuthn ناقصة.' };
      }
      const cd = JSON.parse(new TextDecoder().decode(new Uint8Array(assertion.response.clientDataJSON)));
      if (cd.type !== 'webauthn.get') return { ok: false, error: 'نوع التحقق غير صالح.' };
      if (cd.challenge !== expectedChallenge) return { ok: false, error: 'فشل تطابق التحدي العشوائي (Challenge mismatch).' };
      if (location.protocol.startsWith('http') && cd.origin !== location.origin) {
        return { ok: false, error: 'عدم تطابق النطاق (Origin mismatch).' };
      }
      const authData = new Uint8Array(assertion.response.authenticatorData);
      if (authData.length < 37) return { ok: false, error: 'بيانات المصادق غير مكتملة.' };
      const flags = authData[32];
      const upFlag = (flags & 0x01) !== 0;
      const uvFlag = (flags & 0x04) !== 0;
      if (!upFlag || !uvFlag) return { ok: false, error: 'لم يُؤكَّد حضور المستخدم أو التحقق البيومتري.' };
      let serverVerified = false;
      if (serverVerifyEndpoint) {
        const resp = await fetch(serverVerifyEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            id: assertion.id,
            rawId: _toB64Url(assertion.rawId),
            clientDataJSON: _toB64Url(assertion.response.clientDataJSON),
            authenticatorData: _toB64Url(assertion.response.authenticatorData),
            signature: _toB64Url(assertion.response.signature),
            expectedChallenge
          })
        });
        if (!resp.ok) return { ok: false, error: 'رفض الخادم توقيع البصمة.' };
        serverVerified = true;
      }
      await logAudit('WEBAUTHN_VERIFY', 'INFO', serverVerified ? 'تحقق WebAuthn موثّق من الخادم' : 'تحقق WebAuthn محلي فقط (يعتمد على قفل هذا الجهاز)');
      return { ok: true, serverVerified, localWarning: !serverVerified };
    } catch (err) {
      await logAudit('WEBAUTHN_DENY', 'WARN', 'فشل تحقق البصمة');
      return { ok: false, error: (err && err.message) || 'لم تكتمل البصمة' };
    }
  }

  // ---- RFC 6238 TOTP / 2FA ----
  const B32_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function generateTotpSecret(len = 20) {
    const a = new Uint8Array(len);
    crypto.getRandomValues(a);
    let out = '';
    for (let i = 0; i < len; i++) out += B32_ALPHA[a[i] % 32];
    /* V26.0 AEGIS: plaintext local TOTP storage disabled in favor of Firebase server MFA */
    logAudit('TOTP_SETUP', 'INFO', 'تم توليد سر مصادقة ثنائية (TOTP) محلي جديد');
    return out;
  }
  function getTotpSecret() {
    return localStorage.getItem(TOTP_SECRET_KEY) || '';
  }
  function base32ToBytes(b32) {
    const clean = String(b32 || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = '';
    for (let i = 0; i < clean.length; i++) bits += B32_ALPHA.indexOf(clean[i]).toString(2).padStart(5, '0');
    const bytes = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
    return new Uint8Array(bytes);
  }
  async function computeTotp(secretB32, stepOffset = 0) {
    const keyBytes = base32ToBytes(secretB32);
    if (!keyBytes.length) return '';
    const counter = Math.floor(Date.now() / 30000) + stepOffset;
    const msg = new ArrayBuffer(8);
    const dv = new DataView(msg);
    dv.setUint32(4, counter >>> 0, false);
    dv.setUint32(0, Math.floor(counter / 0x100000000), false);
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
    const off = sig[sig.length - 1] & 0x0f;
    const code = ((sig[off] & 0x7f) << 24) | ((sig[off + 1] & 0xff) << 16) | ((sig[off + 2] & 0xff) << 8) | (sig[off + 3] & 0xff);
    return String(code % 1000000).padStart(6, '0');
  }
  async function verifyTotp(userCode) {
    const secret = getTotpSecret();
    if (!secret) return { ok: false, error: 'لم يُفعَّل رمز 2FA بعد.' };
    const clean = String(userCode || '').replace(/\D/g, '');
    if (clean.length !== 6) return { ok: false, error: 'أدخل رمزاً مكوّناً من 6 أرقام.' };
    for (const off of [-1, 0, 1]) {
      if ((await computeTotp(secret, off)) === clean) {
        await logAudit('TOTP_VERIFY', 'INFO', 'تحقق 2FA ناجح');
        return { ok: true };
      }
    }
    await logAudit('TOTP_DENY', 'WARN', 'رمز 2FA غير صحيح');
    return { ok: false, error: 'رمز المصادقة الثنائية غير صحيح.' };
  }

  // ---- Sun Owner Private Password (Local Only, PBKDF2) ----
  async function setOwnerPassword(pass) {
    if (!pass || pass.length < 8) return { ok: false, error: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.' };
    const salt = randomHex(16);
    const hash = await pbkdf2Hex(pass, salt);
    localStorage.setItem(OWNER_PASS_KEY, JSON.stringify({ salt, hash, iter: 120000, setAt: new Date().toISOString() }));
    await logAudit('OWNER_PASS_SET', 'INFO', 'تم حفظ تجزئة كلمة مرور المالك محلياً (PBKDF2-SHA256)');
    return { ok: true };
  }
  function hasOwnerPassword() {
    return !!localStorage.getItem(OWNER_PASS_KEY);
  }
  async function verifyOwnerPassword(pass) {
    try {
      const rec = JSON.parse(localStorage.getItem(OWNER_PASS_KEY) || 'null');
      if (!rec) return { ok: false, error: 'لم تُعيَّن كلمة مرور المالك بعد.' };
      const hash = await pbkdf2Hex(pass, rec.salt, rec.iter || 120000);
      if (hash === rec.hash) {
        await logAudit('OWNER_PASS_OK', 'INFO', 'تحقق كلمة مرور المالك ناجح');
        return { ok: true };
      }
      await logAudit('OWNER_PASS_DENY', 'WARN', 'كلمة مرور المالك خاطئة');
      return { ok: false, error: 'كلمة المرور غير صحيحة.' };
    } catch { return { ok: false, error: 'خطأ في التحقق المحلي.' }; }
  }

  // ---- Note 22 & 23: Least-Privilege Guest Keys (Sun & Shield HARD-BLOCKED) ----
  function getGuestKeys() {
    try { return JSON.parse(localStorage.getItem(GUEST_KEYS) || '[]'); } catch { return []; }
  }
  function saveGuestKeys(list) {
    localStorage.setItem(GUEST_KEYS, JSON.stringify(list));
  }
  async function createGuestKey({ label, target, scope, expiresHours, maxUses }) {
    // HARD SECURITY INVARIANT (Note #23): NEVER delegate Sun or Shield!
    if (target === 'sun' || target === 'shield' || /sun_core|planet_shield/i.test(String(target))) {
      await logAudit('DELEGATION_BLOCKED', 'CRITICAL', 'محاولة مرفوضة لمنح صلاحية إلى الشمس أو الدرع', String(target));
      throw new Error('ممنوع أمنياً: لا يمكن منح أي صلاحية دخول إلى الشمس أو كوكب الدرع.');
    }
    const rawPass = 'GT-' + randomHex(3).toUpperCase() + '-' + randomHex(3).toUpperCase();
    const salt = randomHex(8);
    const hash = await sha256Hex(salt + ':' + rawPass);
    const rec = {
      id: 'GK-' + randomHex(4).toUpperCase(),
      label: String(label || 'ضيف غير مسمى').slice(0, 80),
      target: 'gamma',
      scope: String(scope || 'READ_ONLY'), // READ_ONLY | VIEW_TIMETABLE | VIEW_OFFERS
      salt,
      hash,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + Math.max(1, Number(expiresHours || 24)) * 3600 * 1000).toISOString(),
      maxUses: Math.max(1, Number(maxUses || 3)),
      usedCount: 0,
      revoked: false
    };
    const list = getGuestKeys();
    list.unshift(rec);
    saveGuestKeys(list);
    await logAudit('GUEST_KEY_CREATE', 'INFO', 'توليد مفتاح ضيف محدود الصلاحية لـ: ' + rec.label + ' (' + rec.scope + ')', 'gamma');
    return { record: rec, plainOnce: rawPass };
  }
  async function verifyGuestKey(rawPass, targetPlanet) {
    // HARD BLOCK for Sun & Shield
    if (targetPlanet === 'sun' || targetPlanet === 'shield') {
      await logAudit('DELEGATION_DENY', 'CRITICAL', 'رُفض استخدام رمز ضيف على: ' + targetPlanet, targetPlanet);
      return { ok: false, error: 'ممنوع مطلقاً: الشمس وكوكب الدرع للمالك فقط.' };
    }
    const list = getGuestKeys();
    for (const k of list) {
      if (k.revoked) continue;
      if (Date.now() > new Date(k.expiresAt).getTime()) continue;
      if (k.usedCount >= k.maxUses) continue;
      const calc = await sha256Hex(k.salt + ':' + String(rawPass || '').trim());
      if (calc === k.hash) {
        k.usedCount += 1;
        saveGuestKeys(list);
        await logAudit('GUEST_KEY_USE', 'INFO', 'استخدام رمز ضيف محدود: ' + k.label + ' (' + k.usedCount + '/' + k.maxUses + ')', 'gamma');
        return { ok: true, key: k };
      }
    }
    await logAudit('GUEST_KEY_FAIL', 'WARN', 'محاولة دخول برمز ضيف غير صالح أو منتهي', targetPlanet);
    return { ok: false, error: 'رمز الضيف غير صالح أو منتهي أو مُبطَل.' };
  }
  async function revokeGuestKey(id) {
    const list = getGuestKeys().map(k => k.id === id ? Object.assign({}, k, { revoked: true, revokedAt: new Date().toISOString() }) : k);
    saveGuestKeys(list);
    await logAudit('GUEST_KEY_REVOKE', 'WARN', 'إبطال رمز ضيف: ' + id, 'gamma');
  }

  // ---- OWASP Suspicious File Blocker ----
  const ALLOWED_EXTS = new Set(['csv', 'json', 'zip', 'pdf', 'txt', 'png', 'jpg', 'jpeg', 'html', 'yml', 'yaml']);
  const EXEC_EXTS = new Set(['exe', 'msi', 'bat', 'cmd', 'ps1', 'sh', 'vbs', 'jar', 'apk', 'dll', 'scr', 'php', 'phtml', 'jsp', 'aspx', 'com']);
  const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

  async function inspectUploadedFile(file, opts) {
    const options = opts || {};
    const reasons = [];
    const name = String(file && file.name || '');
    const size = Number(file && file.size || 0);
    const maxBytes = options.maxBytes || MAX_FILE_BYTES;
    const allowHtml = !!options.allowHtml;

    if (!file) return { safe: false, blocked: true, reasons: ['لا يوجد ملف'] };
    if (name.length > 140) reasons.push('اسم الملف طويل بشكل غير طبيعي (>140 حرف)');
    if (/(\.\.[\/]|%00| |:)/.test(name)) reasons.push('محاولة اجتياز مسار أو محرف خطير في اسم الملف');

    const parts = name.toLowerCase().split('.');
    if (parts.length < 2) reasons.push('ملف بدون امتداد واضح');
    const ext = parts[parts.length - 1];
    // Double extension check (e.g. report.pdf.exe or file.csv.php)
    for (let i = 1; i < parts.length - 1; i++) {
      if (EXEC_EXTS.has(parts[i])) reasons.push('امتداد مزدوج خطير مكتشف: .' + parts[i]);
    }
    if (EXEC_EXTS.has(ext)) reasons.push('امتداد تنفيذي محظور: .' + ext);
    if (!ALLOWED_EXTS.has(ext)) reasons.push('امتداد غير مدرج في القائمة البيضاء: .' + ext);
    if (ext === 'html' && !allowHtml) reasons.push('ملفات HTML غير مسموح بها في هذا القسم');
    if (size === 0) reasons.push('ملف فارغ (0 بايت)');
    if (size > maxBytes) reasons.push('حجم الملف يتجاوز الحد الأقصى المسموح (' + Math.round(maxBytes / 1048576) + ' MB)');

    // Magic bytes inspection
    let head = new Uint8Array(0);
    try {
      head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    } catch { reasons.push('تعذرت قراءة ترويسة الملف الثنائية'); }
    const hexHead = Array.from(head).map(b => b.toString(16).padStart(2, '0')).join('');
    // PE/EXE (MZ), ELF, Mach-O
    if (hexHead.startsWith('4d5a') || hexHead.startsWith('7f454c46') || hexHead.startsWith('cafebabe')) {
      reasons.push('بصمة ثنائية لملف تنفيذي (MZ/ELF) مموّه!');
    }
    if (ext === 'zip' && !hexHead.startsWith('504b0304') && !hexHead.startsWith('504b0506')) {
      reasons.push('البصمة الثنائية لا تطابق ملف ZIP حقيقي (Magic Bytes mismatch)');
    }
    if (ext === 'pdf' && !hexHead.startsWith('25504446')) {
      reasons.push('البصمة الثنائية لا تطابق ملف PDF حقيقي');
    }
    if (ext === 'png' && !hexHead.startsWith('89504e47')) {
      reasons.push('البصمة الثنائية لا تطابق صورة PNG حقيقية');
    }
    if ((ext === 'jpg' || ext === 'jpeg') && !hexHead.startsWith('ffd8ff')) {
      reasons.push('البصمة الثنائية لا تطابق صورة JPEG حقيقية');
    }

    // Text payload scan for CSV / JSON / TXT
    if (ext === 'csv' || ext === 'json' || ext === 'txt') {
      try {
        const sample = await file.slice(0, 262144).text();
        if (/<script[\s>]|javascript:|onerror\s*=|onload\s*=|eval\s*\(|new\s+Function\s*\(/i.test(sample)) {
          reasons.push('محتوى نصي مشبوه (وسم script أو eval أو حمولة XSS)');
        }
      } catch {}
    }

    const safe = reasons.length === 0;
    await logAudit(
      safe ? 'FILE_SCAN_OK' : 'FILE_BLOCKED',
      safe ? 'INFO' : 'CRITICAL',
      (safe ? 'فحص ملف آمن: ' : 'حظر ملف مشبوه: ') + name + (reasons.length ? ' — ' + reasons.join(' | ') : '')
    );
    return { safe, blocked: !safe, name, size, ext, magic: hexHead.slice(0, 8).toUpperCase(), reasons };
  }

  // ---- Privacy Policy & Session Lock ----
  function getPrivacyPolicy() {
    try {
      return Object.assign({
        strictCsp: true,
        redactSensitive: true,
        requireConsentOnExport: true,
        noBackgroundMic: true,
        noThirdPartyTelemetry: true
      }, JSON.parse(localStorage.getItem(PRIVACY_KEY) || '{}'));
    } catch {
      return { strictCsp: true, redactSensitive: true, requireConsentOnExport: true, noBackgroundMic: true, noThirdPartyTelemetry: true };
    }
  }
  function savePrivacyPolicy(p) {
    localStorage.setItem(PRIVACY_KEY, JSON.stringify(p));
    logAudit('PRIVACY_UPDATE', 'INFO', 'تحديث إعدادات سياسة الخصوصية الصارمة');
  }
  function lockSessionNow() {
    sessionStorage.removeItem(SESSION_KEY);
    logAudit('SESSION_LOCK', 'INFO', 'قفل ومسح الجلسة النشطة فوراً');
  }

  // ---- Note 24: Silent Arabic Voice Navigator (Push-to-Talk, ZERO TTS!) ----
  function initSilentVoiceNav(opts) {
    const options = opts || {};
    const onCommand = options.onCommand || function (target) {
      if (target === 'index') location.href = 'index.html';
      else if (target === 'sun') location.href = 'sun_core.html';
      else if (target === 'gamma') location.href = 'planet_gamma.html';
      else if (target === 'shield') location.href = 'planet_shield.html';
      else if (target === 'lock') { lockSessionNow(); location.href = 'index.html'; }
    };

    const wrap = document.createElement('div');
    wrap.id = 'silentVoiceHud';
    wrap.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:9960;display:flex;align-items:center;gap:6px;flex-wrap:nowrap;max-width:calc(100vw - 24px);direction:rtl;font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;';
    wrap.innerHTML =
      '<button id="svMicBtn" type="button" title="أوامر صوتية صامتة بالعربية (اضغط للتحدث)" style="background:#0f172a;color:#38bdf8;border:1px solid #38bdf8;border-radius:999px;padding:10px 14px;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 4px 18px rgba(0,0,0,.45);">🎤 أمر صوتي صامت</button>' +
      '<input id="svTextCmd" type="text" placeholder="قل/اكتب: النظام الشمسي / غاما / الشمس / الدرع" style="background:rgba(15,23,42,.92);color:#e2e8f0;border:1px solid #334155;border-radius:999px;padding:8px 12px;font-size:12px;width:140px;max-width:36vw;outline:none;">' +
      '<span id="svToast" style="display:none;background:rgba(16,185,129,.18);color:#6ee7b7;border:1px solid #10b981;border-radius:999px;padding:6px 12px;font-size:12px;"></span>';
    document.body.appendChild(wrap);

    const btn = wrap.querySelector('#svMicBtn');
    const txt = wrap.querySelector('#svTextCmd');
    const toast = wrap.querySelector('#svToast');

    function showToast(msg, ok) {
      toast.textContent = msg;
      toast.style.display = 'inline-block';
      toast.style.borderColor = ok ? '#10b981' : '#f59e0b';
      toast.style.color = ok ? '#6ee7b7' : '#fde68a';
      clearTimeout(toast._t);
      toast._t = setTimeout(() => { toast.style.display = 'none'; }, 3500);
    }

    function dispatchArabicCommand(raw) {
      const c = String(raw || '').trim().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
      if (!c) return;
      if (/(شمس|نواه|النواه)/.test(c)) {
        showToast('تم فهم: ' + raw + ' ← بوابة الشمس', true);
        logAudit('VOICE_NAV', 'INFO', 'أمر صوتي صامت: ' + raw, 'sun');
        setTimeout(() => onCommand('sun', raw), 350);
      } else if (/(غاما|جاما|قمه)/.test(c)) {
        showToast('تم فهم: ' + raw + ' ← كوكب غاما', true);
        logAudit('VOICE_NAV', 'INFO', 'أمر صوتي صامت: ' + raw, 'gamma');
        setTimeout(() => onCommand('gamma', raw), 350);
      } else if (/(درع|حمايه|الحمايه)/.test(c)) {
        showToast('تم فهم: ' + raw + ' ← بوابة الدرع', true);
        logAudit('VOICE_NAV', 'INFO', 'أمر صوتي صامت: ' + raw, 'shield');
        setTimeout(() => onCommand('shield', raw), 350);
      } else if (/(شمسي|الشمسي|رجوع|نظام|النظام|رئيسيه|الرئيسيه|فضاء|منظومه|المنظومه)/.test(c)) {
        showToast('تم فهم: ' + raw + ' ← النظام الشمسي', true);
        setTimeout(() => onCommand('index', raw), 350);
      } else if (/(اوقف|توقف|ثبت|وقف)/.test(c)) {
        showToast('تم فهم: إيقاف الدوران', true);
        onCommand('pause', raw);
      } else if (/(شغل|دور|استأنف|حرك)/.test(c)) {
        showToast('تم فهم: تشغيل الدوران', true);
        onCommand('resume', raw);
      } else if (/(قفل|اقفل|خروج|اغلق)/.test(c)) {
        showToast('تم فهم: قفل الجلسة', true);
        setTimeout(() => onCommand('lock', raw), 300);
      } else {
        showToast('لم يُطابق الأمر: ' + raw, false);
      }
    }

    txt.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        dispatchArabicCommand(txt.value);
        txt.value = '';
      }
    });

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      btn.textContent = '⌨️ متصفح بدون ميكروفون';
      btn.addEventListener('click', () => {
        showToast('المتصفح لا يدعم Web Speech API — استخدم خانة الكتابة', false);
        txt.focus();
      });
      return;
    }

    let rec = null;
    let listening = false;
    btn.addEventListener('click', () => {
      if (listening && rec) {
        try { rec.stop(); } catch {}
        return;
      }
      rec = new SR();
      rec.lang = 'ar-DZ';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      listening = true;
      btn.textContent = '🔴 جارٍ الاستماع...';
      btn.style.borderColor = '#ef4444';
      btn.style.color = '#fca5a5';
      rec.onresult = (ev) => {
        const transcript = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : '';
        dispatchArabicCommand(transcript);
      };
      rec.onerror = (ev) => {
        showToast('تعذّر الالتقاط الصوتي: ' + (ev.error || 'غير معروف'), false);
      };
      rec.onend = () => {
        listening = false;
        btn.textContent = '🎤 أمر صوتي صامت';
        btn.style.borderColor = '#38bdf8';
        btn.style.color = '#38bdf8';
      };
      try { rec.start(); } catch { listening = false; }
    });
  }

  
  // V5.3: Automatic Inactivity Session Lock (15 minutes)
  let _idleTimer = null;
  function resetIdleTimer() {
    clearTimeout(_idleTimer);
    _idleTimer = setTimeout(() => {
      if (sessionStorage.getItem(SESSION_KEY)) {
        lockSessionNow();
        if (!location.pathname.endsWith('index.html') && location.pathname !== '/') {
          location.href = 'index.html';
        }
      }
    }, 15 * 60 * 1000);
  }
  ['click', 'keydown', 'pointerdown', 'touchstart'].forEach(ev => window.addEventListener(ev, resetIdleTimer, { passive: true }));
  resetIdleTimer();

  
  // V5.6: Centralized Security Toggles (managed ONLY INSIDE Sun after Owner login!)
  const SEC_POL_KEY = 'solar_sec_policy_v56';
  function getSecPolicy() {
    try {
      return Object.assign({
        sun: { bio: false, totp: false },
        shield: { bio: false, totp: false },
        gamma: { bio: false, totp: false }
      }, JSON.parse(localStorage.getItem(SEC_POL_KEY) || '{}'));
    } catch {
      return {
        sun: { bio: false, totp: false },
        shield: { bio: false, totp: false },
        gamma: { bio: false, totp: false }
      };
    }
  }
  function saveSecPolicy(pol) {
    localStorage.setItem(SEC_POL_KEY, JSON.stringify(pol));
    logAudit('SEC_POLICY_UPDATE', 'INFO', 'تحديث سياسة البصمة و2FA المركزية من داخل الشمس');
  }
  function hasMfaOwnerSession() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      return !!(s && s.role === 'owner' && s.uid && s.mfaVerified === true);
    } catch { return false; }
  }
  function hasOwnerSession() {
    try {
      const ss = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      return !!(ss && ss.role === 'owner' && ss.uid);
    } catch { return false; }
  }

  window.SolarSec = {
    escapeHtml, sha256Hex, pbkdf2Hex, randomHex, getDeviceId, setDeviceBlackHoleLock, getDeviceBlackHoleRemainingSec, clearDeviceBlackHoleLock,
    getBannedDevices, isCurrentDeviceBanned, banCurrentDevice, unbanDevice,
    logAudit, getAuditLogs, verifyAuditChain,
    saveVaultSnapshot, listVaultSnapshots,
    isWebAuthnSupported, registerBiometric, verifyBiometric,
    generateTotpSecret, getTotpSecret, computeTotp, verifyTotp,
    setOwnerPassword, hasOwnerPassword, verifyOwnerPassword,
    getGuestKeys, createGuestKey, verifyGuestKey, revokeGuestKey,
    inspectUploadedFile,
    getSecPolicy, saveSecPolicy, hasOwnerSession, hasMfaOwnerSession,
    getPrivacyPolicy, savePrivacyPolicy, lockSessionNow,
    initSilentVoiceNav,
    KEYS: { BANNED_KEY, GUEST_KEYS, LINKS_KEY, OWNER_PASS_KEY, TOTP_SECRET_KEY, WEBAUTHN_CRED_KEY, SESSION_KEY, PRIVACY_KEY }
  };
})();
