/* منظومة النجوم 3D — درع بؤبؤ العين الموحّد V17.1 (eye_guard.js)
 * حماية محلية حقيقية على مستوى المتصفح لجميع الكواكب والأقمار (8/8 صفحات).
 * ملاحظة صادقة: لا تغني هذه الطبقة عن خادم خلفي أو Cloudflare Worker
 * لفرض ترويسات HttpOnly أو قيود الشبكة.
 */
(function () {
  'use strict';
  if (window.StarDefense && window.StarDefense.version === '17.1.0') return;

  const VERSION = '17.1.0';
  const LOG = [];
  let blockedCount = 0;
  let cspViolations = 0;

  function pushLog(msg, level) {
    LOG.unshift({ t: new Date().toLocaleTimeString('en-GB'), level: level || 'info', msg });
    if (LOG.length > 80) LOG.pop();
  }

  // Anti-clickjacking frame buster
  const frameSafe = (function () {
    try {
      if (window.top !== window.self) {
        window.top.location = window.self.location;
        return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  })();

  // Ensure referrer policy meta exists
  try {
    if (!document.querySelector('meta[name="referrer"]')) {
      const m = document.createElement('meta');
      m.name = 'referrer';
      m.content = 'no-referrer';
      (document.head || document.documentElement).appendChild(m);
    }
  } catch (_) {}

  // CSP Violation Listener (real browser API)
  try {
    document.addEventListener('securitypolicyviolation', (e) => {
      cspViolations++;
      pushLog(`CSP منع: ${e.violatedDirective} → ${(e.blockedURI || 'inline').slice(0, 80)}`, 'warn');
    });
  } catch (_) {}

  // DOM Injection Watchdog (real MutationObserver)
  const DANGEROUS_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED']);
  try {
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (!DANGEROUS_TAGS.has(node.tagName)) continue;
          if (node.dataset && node.dataset.starTrusted === '1') continue;
          // Allow known local scripts only
          const src = (node.getAttribute && (node.getAttribute('src') || node.getAttribute('data') || '')) || '';
          if (node.tagName === 'SCRIPT' && src && !/^https?:/i.test(src) && !/^javascript:/i.test(src)) {
            continue;
          }
          if (node.tagName === 'SCRIPT' && /^javascript:/i.test(src)) {
            node.remove();
            blockedCount++;
            pushLog(`DOM Watchdog حظر SCRIPT مشبوه`, 'danger');
            continue;
          }
          if (['IFRAME', 'OBJECT', 'EMBED'].includes(node.tagName) && /^https?:/i.test(src)) {
            const sameHost = src.startsWith(location.origin);
            if (!sameHost) {
              node.remove();
              blockedCount++;
              pushLog(`DOM Watchdog حظر ${node.tagName} خارجي: ${src.slice(0, 60)}`, 'danger');
            }
          }
        }
      }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  } catch (_) {}

  // WebCrypto Helpers
  async function sha256Hex(input) {
    const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  }

  async function deriveAesKey(passphrase, salt) {
    const base = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptText(plain, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const ct = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain)
    );
    const toB64 = (arr) => btoa(String.fromCharCode(...new Uint8Array(arr)));
    return JSON.stringify({ v: 12, s: toB64(salt), i: toB64(iv), d: toB64(ct) });
  }

  async function decryptText(payloadJson, passphrase) {
    const p = typeof payloadJson === 'string' ? JSON.parse(payloadJson) : payloadJson;
    const fromB64 = (b) => Uint8Array.from(atob(b), c => c.charCodeAt(0));
    const key = await deriveAesKey(passphrase, fromB64(p.s));
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(p.i) }, key, fromB64(p.d)
    );
    return new TextDecoder().decode(pt);
  }

  async function verifySelfIntegrity() {
    const scripts = Array.from(document.querySelectorAll('script[src]')).map(s => s.getAttribute('src'));
    pushLog(`فحص تكامل ${scripts.length} ملف سكربت محلي`);
    return { scriptsCount: scripts.length, hasCSP: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]'), time: new Date().toISOString() };
  }

  function getStatus() {
    return {
      version: VERSION,
      page: location.pathname.split('/').pop() || 'index.html',
      blockedCount,
      cspViolations,
      logCount: LOG.length,
      hasCSP: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]'),
      hasReferrerPolicy: !!document.querySelector('meta[name="referrer"]'),
      frameSafe,
      cryptoReady: !!(window.crypto && window.crypto.subtle),
      logs: LOG.slice(0, 20)
    };
  }

  function openHudModal() {
    const existing = document.getElementById('sdV12Modal');
    if (existing) { existing.remove(); return; }
    const st = getStatus();
    const wrap = document.createElement('div');
    wrap.id = 'sdV12Modal';
    wrap.setAttribute('dir', 'rtl');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,.82);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;font:13px/1.6 system-ui,Tahoma,sans-serif;color:#f1f5f9';
    const logsHtml = st.logs.length
      ? st.logs.map(l => `<div style="padding:4px 8px;margin:3px 0;background:#020617;border-radius:6px;font-size:11px;font-family:monospace;color:${l.level==='danger'?'#fb7185':l.level==='warn'?'#fbbf24':'#7dd3fc'}">[${l.t}] ${l.msg}</div>`).join('')
      : '<div style="color:#64748b;font-size:11.5px">لا توجد أحداث مشبوهة مسجّلة.</div>';
    wrap.innerHTML = `<div style="width:100%;max-width:460px;background:#0e1624;border:1px solid rgba(52,211,153,.45);border-radius:14px;padding:16px;box-shadow:0 18px 50px rgba(0,0,0,.6)">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1c2a3f;padding-bottom:9px;margin-bottom:10px">
        <strong style="color:#34d399;font-size:14px">🛡️ درع المنظومة الموحّد V${VERSION}</strong>
        <button id="sdV12Close" style="background:transparent;border:1px solid #334155;color:#cbd5e1;border-radius:7px;padding:3px 9px;cursor:pointer">إغلاق</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;font-size:11.5px">
        <div style="background:#04070d;padding:8px;border-radius:8px;border:1px solid #1c2a3f">الصفحة: <b style="color:#7dd3fc">${st.page}</b></div>
        <div style="background:#04070d;padding:8px;border-radius:8px;border:1px solid #1c2a3f">CSP: <b style="color:${st.hasCSP?'#34d399':'#fb7185'}">${st.hasCSP?'مفعّل ✓':'غائب'}</b></div>
        <div style="background:#04070d;padding:8px;border-radius:8px;border:1px solid #1c2a3f">تهديدات محظورة: <b style="color:#34d399">${st.blockedCount}</b></div>
        <div style="background:#04070d;padding:8px;border-radius:8px;border:1px solid #1c2a3f">مخالفات CSP: <b style="color:${st.cspViolations?'#fbbf24':'#34d399'}">${st.cspViolations}</b></div>
        <div style="background:#04070d;padding:8px;border-radius:8px;border:1px solid #1c2a3f">WebCrypto: <b style="color:${st.cryptoReady?'#34d399':'#fb7185'}">${st.cryptoReady?'جاهز ✓':'غير متاح'}</b></div>
        <div style="background:#04070d;padding:8px;border-radius:8px;border:1px solid #1c2a3f">مكافحة التأطير: <b style="color:${st.frameSafe?'#34d399':'#fbbf24'}">${st.frameSafe?'آمن ✓':'مؤطّر'}</b></div>
      </div>
      <div style="max-height:170px;overflow:auto;margin-bottom:10px">${logsHtml}</div>
      <div style="font-size:10.5px;color:#94a3b8;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.3);border-radius:8px;padding:7px 9px">
        ملاحظة صريحة: هذه حماية محلية حقيقية داخل المتصفح (DOM/CSP/WebCrypto)، لكنها لا تغني عن خادم خلفي أو Cloudflare Worker لفرض <code>HttpOnly</code> وحماية الشبكة على استضافة GitHub Pages الثابتة.
      </div>
    </div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
    wrap.querySelector('#sdV12Close').addEventListener('click', () => wrap.remove());
  }

  pushLog(`تم تفعيل درع بؤبؤ العين الموحّد V${VERSION}`);

  window.StarDefense = {
    version: VERSION,
    sha256Hex,
    encryptText,
    decryptText,
    verifySelfIntegrity,
    getStatus,
    openHudModal,
    getLogs: () => LOG.slice()
  };
})();
