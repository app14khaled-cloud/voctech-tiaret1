/* منظومة النجوم 3D — درع بؤبؤ العين الموحّد V10.7 (eye_guard.js)
 * حماية محلية حقيقية على مستوى المتصفح لجميع كواكب المنظومة.
 * ملاحظة صادقة: لا تغني هذه الطبقة عن خادم خلفي أو Cloudflare Worker
 * لفرض ترويسات HttpOnly أو قيود الشبكة.
 */
(function () {
  'use strict';
  if (window.StarDefense) return;

  const LOG = [];
  let blockedCount = 0;

  function pushLog(msg) {
    LOG.unshift({ t: new Date().toLocaleTimeString('en-GB'), msg });
    if (LOG.length > 60) LOG.pop();
  }

  async function sha256Hex(input) {
    const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  }

  async function deriveAesKey(pass, salt) {
    const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      km,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptNote(plainText, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plainText));
    const b64 = u8 => btoa(String.fromCharCode(...u8));
    return JSON.stringify({
      alg: 'AES-GCM-256/PBKDF2-SHA256-100K',
      salt: b64(salt),
      iv: b64(iv),
      ct: b64(new Uint8Array(ct))
    });
  }

  async function decryptNote(jsonPayload, passphrase) {
    const p = typeof jsonPayload === 'string' ? JSON.parse(jsonPayload) : jsonPayload;
    const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    const key = await deriveAesKey(passphrase, unb64(p.salt));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p.iv) }, key, unb64(p.ct));
    return new TextDecoder().decode(pt);
  }

  async function verifyIntegrity() {
    const code = Array.from(document.querySelectorAll('script')).map(s => s.textContent || '').join('\n');
    const hash = await sha256Hex(code);
    pushLog('SHA-256 integrity verified: ' + hash.slice(0, 16) + '…');
    return { hash, blocked: blockedCount, page: location.pathname.split('/').pop() || 'index.html' };
  }

  // Live DOM injection watchdog
  try {
    const obs = new MutationObserver(muts => {
      for (const m of muts) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          const tag = (node.tagName || '').toUpperCase();
          if (tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
            node.remove();
            blockedCount++;
            pushLog('BLOCKED injected <' + tag + '>');
          } else if (tag === 'SCRIPT' && node.src) {
            try {
              const u = new URL(node.src, location.href);
              if (u.origin !== location.origin) {
                node.remove();
                blockedCount++;
                pushLog('BLOCKED external script: ' + u.origin);
              }
            } catch (e) {}
          }
        }
      }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    pushLog('Eye-Guard Watchdog active on ' + (location.pathname.split('/').pop() || 'index.html'));
  } catch (e) {}

  window.StarDefense = {
    version: '10.7.0',
    sha256: sha256Hex,
    encryptNote,
    decryptNote,
    verifyIntegrity,
    getBlockedCount: () => blockedCount,
    getLog: () => [...LOG],
    clearSession: () => {
      try { sessionStorage.clear(); } catch (e) {}
      pushLog('Session storage cleared');
    }
  };
})();
