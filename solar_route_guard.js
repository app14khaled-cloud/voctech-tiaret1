/* solar_route_guard.js — بوابة السيادة الموحّدة V34.0 MFA_SYNC_FIX */
(function(){
  'use strict';
  const VERSION = 'V34.0 MFA_SYNC_FIX';
  const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const PUBLIC_PAGES = new Set(['index.html', 'mfa_enroll.html', 'cloud_nexus.html', 'trinity_os_v31.html', 'delta_play_studio_v33_max.html']);
  if (PUBLIC_PAGES.has(page)) return;

  const KEYS = ['solar_active_session_v5', 'solar_owner_session_v1'];

  function readObj(storage, key) {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function isValidObj(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.mfaVerified !== true) return false;
    if (obj.exp && Number(obj.exp) <= Date.now()) return false;
    return obj.ok === true || (obj.role === 'owner' && !!obj.uid);
  }

  function hasValidMfaSession() {
    try {
      if (window.SolarSec && typeof window.SolarSec.hasMfaOwnerSession === 'function') {
        if (window.SolarSec.hasMfaOwnerSession()) return true;
      }
      if (window.SolarSecurity && typeof window.SolarSecurity.hasMfaOwnerSession === 'function') {
        if (window.SolarSecurity.hasMfaOwnerSession()) return true;
      }
      for (const k of KEYS) {
        const ss = readObj(sessionStorage, k);
        if (isValidObj(ss)) return true;
        const ls = readObj(localStorage, k);
        if (isValidObj(ls)) {
          // Hydrate sessionStorage for current tab so SolarSec.hasMfaOwnerSession() matches too
          try { sessionStorage.setItem('solar_active_session_v5', JSON.stringify(ls)); } catch {}
          return true;
        }
      }
      return false;
    } catch { return false; }
  }

  function hasLegacyPlainTotp() {
    try {
      return !!(localStorage.getItem('solar_totp_secret_v1') || localStorage.getItem('totp_secret'));
    } catch { return false; }
  }

  function pageLabel(p) {
    const map = {
      'master_portal_3010.html': 'البوابة الموحدة',
      'cosmos_command.html': 'جسر القيادة الكوني 3D',
      'apex_command_3099.html': 'منصة APEX الآمنة',
      'sun_core.html': 'قلب الشمس',
      'planet_gamma.html': 'كوكب غاما',
      'planet_beta.html': 'كوكب بيتا',
      'planet_delta.html': 'كوكب دالتا',
      'planet_shield.html': 'درع الكوكب 3D',
      'nova_os.html': 'نظام NOVA OS',
      'sovereign_command.html': 'مركز السيادة والتحليل والتدقيق',
      'live_hub_3010.html': 'مركز التكنولوجيا الحية',
      'star_ledger.html': 'سجل النجوم',
      'gamma_moon_ai.html': 'قمر غاما AI',
      'aegis_omega_soc.html': 'درع إيجيس SOC',
      'binary_explorer.html': 'مستكشف الباينري'
    };
    return map[p] || p.replace(/\.html$/i, '');
  }

  function mountLockOverlay() {
    if (document.getElementById('sovereign-route-lock')) return;
    const label = pageLabel(page);
    const ret = encodeURIComponent(page);
    const wrap = document.createElement('div');
    wrap.id = 'sovereign-route-lock';
    wrap.setAttribute('dir', 'rtl');
    wrap.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:2147483647',
      'background:radial-gradient(circle at 50% 25%, #0c2238 0%, #050a14 62%, #02040a 100%)',
      'display:flex', 'align-items:center', 'justify-content:center',
      'padding:18px', 'font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif',
      'color:#e6f1ff', 'backdrop-filter:blur(14px)'
    ].join(';');

    wrap.innerHTML = `
      <div style="width:min(460px,96vw);background:rgba(10,20,38,0.92);border:1px solid rgba(56,189,248,0.42);border-radius:20px;padding:24px 20px;box-shadow:0 24px 70px rgba(0,0,0,0.72),0 0 40px rgba(14,165,233,0.16);text-align:center;">
        <div style="width:58px;height:58px;margin:0 auto 12px;border-radius:16px;background:linear-gradient(135deg,#0ea5e9,#10b981);display:flex;align-items:center;justify-content:center;font-size:28px;box-shadow:0 8px 26px rgba(14,165,233,0.4);">🛡️</div>
        <div style="font-size:12px;letter-spacing:1.2px;color:#38bdf8;font-weight:700;margin-bottom:4px;">${VERSION} · MFA ROUTE GUARD</div>
        <h2 style="margin:0 0 8px;font-size:20px;color:#f8fafc;">القطاع محمي: ${label}</h2>
        <p style="margin:0 0 16px;font-size:13.5px;line-height:1.65;color:#cbd5e1;">
          هذه الصفحة مغلقة ببوابة السيادة الموحّدة ولا تفتح دون جلسة مالك موثّقة بالمصادقة الثنائية الخادمية (<strong>Firebase TOTP MFA</strong>).
        </p>
        <div style="display:grid;gap:9px;margin-bottom:14px;">
          <a href="cloud_nexus.html?return=${ret}" style="display:block;padding:12px 14px;border-radius:12px;background:linear-gradient(135deg,#10b981,#0ea5e9);color:#fff;text-decoration:none;font-weight:700;font-size:14px;">☁️ الدخول السحابي بـ MFA والعودة تلقائياً</a>
          <a href="mfa_enroll.html?return=${ret}" style="display:block;padding:11px 14px;border-radius:12px;background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.45);color:#fcd34d;text-decoration:none;font-weight:700;font-size:13.5px;">🔑 تحقق Google Authenticator والعودة</a>
          <a href="index.html" style="display:block;padding:10px 14px;border-radius:12px;background:rgba(14,165,233,0.14);border:1px solid rgba(56,189,248,0.38);color:#bae6fd;text-decoration:none;font-weight:600;font-size:13px;">← البوابة الرئيسية</a>
        </div>
        <div style="font-size:11.5px;line-height:1.55;color:#94a3b8;background:rgba(15,23,42,0.75);border:1px solid rgba(148,163,184,0.2);border-radius:10px;padding:9px 11px;">
          <strong>ملاحظة شفافية أمنية:</strong> قفل الواجهة يمنع الدخول غير المصرّح به داخل المتصفح، لكن الحماية الحديدية للبيانات تُفرض فعلياً على خوادم Google عبر <code>firestore.rules</code> (MFA إلزامي).
        </div>
      </div>`;
    document.body.appendChild(wrap);
  }

  function mountStatusDock() {
    if (document.getElementById('sovereign-status-dock')) return;
    const dock = document.createElement('div');
    dock.id = 'sovereign-status-dock';
    dock.setAttribute('dir', 'rtl');
    dock.style.cssText = [
      'position:fixed', 'bottom:10px', 'right:10px', 'z-index:2147483000',
      'display:flex', 'align-items:center', 'gap:6px', 'flex-wrap:wrap',
      'padding:6px 10px', 'border-radius:999px',
      'background:rgba(7,15,28,0.86)', 'border:1px solid rgba(56,189,248,0.35)',
      'backdrop-filter:blur(8px)', 'font-family:system-ui,sans-serif',
      'font-size:11.5px', 'color:#e2e8f0', 'box-shadow:0 6px 20px rgba(0,0,0,0.45)'
    ].join(';');
    const warn = hasLegacyPlainTotp()
      ? '<span style="color:#fbbf24;" title="يوجد مفتاح TOTP محلي قديم في localStorage">⚠ TOTP محلي</span>'
      : '';
    dock.innerHTML = `
      <span style="color:#34d399;font-weight:700;">● MFA ✓</span>
      <a href="sovereign_command.html" style="color:#7dd3fc;text-decoration:none;font-weight:600;">مركز السيادة</a>
      <a href="nova_os.html" style="color:#c4b5fd;text-decoration:none;">NOVA</a>
      <a href="cloud_nexus.html" style="color:#6ee7b7;text-decoration:none;">السحابة</a>
      ${warn}`;
    document.body.appendChild(dock);
  }

  function enforce() {
    if (hasValidMfaSession()) {
      const old = document.getElementById('sovereign-route-lock');
      if (old) old.remove();
      mountStatusDock();
    } else {
      mountLockOverlay();
    }
  }

  if (document.body) enforce();
  else document.addEventListener('DOMContentLoaded', enforce, { once: true });

  window.addEventListener('storage', enforce);
  window.SovereignGuard = { version: VERSION, hasValidMfaSession, enforce, hasLegacyPlainTotp };
})();
