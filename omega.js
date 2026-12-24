/* ═══════════ OMEGA CORE V2 ═══════════ */
const $ = id => document.getElementById(id);
const te = new TextEncoder();
const td = new TextDecoder();

const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
const unhex = h => Uint8Array.from(h.match(/.{2}/g) || [], x => parseInt(x, 16));
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const ub64 = s => Uint8Array.from(atob(s), x => x.charCodeAt(0));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', te.encode(text));
  return hex(buf);
}

async function sha256d(text) {
  const h1 = await crypto.subtle.digest('SHA-256', te.encode(text));
  const h2 = await crypto.subtle.digest('SHA-256', h1);
  return hex(h2);
}

/* Rule 4 & 9: Toast with 3 status colors only (green / amber / red) */
function toast(msg, type = 'good') {
  const colors = { good: '#34d399', warn: '#f59e0b', bad: '#fb7185' };
  const el = document.createElement('div');
  el.className = 'toast';
  el.style.background = colors[type] || colors.good;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}

/* Rule 3: Black .out box writer */
function out(id, msg, cls = '') {
  const el = $(id);
  if (!el) return;
  el.textContent = msg;
  el.className = 'out' + (cls ? ' ' + cls : '');
}

function copy(text) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => toast('✓ نُسخ النص', 'good'));
  } else {
    toast('النسخ غير مدعوم في هذا المتصفح', 'warn');
  }
}

function download(filename, content, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 450);
}

/* AES-256-GCM + PBKDF2-HMAC-SHA256 (210,000 iterations) */
async function deriveKey(password, salt) {
  const km = await crypto.subtle.importKey(
    'raw', te.encode(password), 'PBKDF2', false, ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' },
    km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}

async function encrypt(password, plaintext) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, key, te.encode(plaintext)
  );
  return {
    format: 'TIARET-AES-256-GCM-V2',
    kdf: 'PBKDF2-HMAC-SHA256',
    iterations: 210000,
    salt: b64(salt),
    iv: b64(iv),
    ct: hex(ct)
  };
}

async function decrypt(password, payload) {
  const key = await deriveKey(password, ub64(payload.salt));
  const ctBuf = payload.ct ? unhex(payload.ct) : ub64(payload.ciphertext);
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ub64(payload.iv) },
    key, ctBuf
  );
  return td.decode(pt);
}
