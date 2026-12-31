/* solar_sync_bus.js — ناقل التزامن والتوازي بين الكواكب V20.0 GALAXY */
(function(){
  'use strict';
  const VERSION = 'V29.0 FINAL_MASTER';
  const BUS_NAME = 'star_system_galaxy_bus_v20';
  const STORE_KEY = 'star_system_galaxy_peers_v20';
  const PLANETS = [{"file": "sun_core.html", "name": "الشمس", "icon": "☀️", "color": "#fbbf24", "role": "مقر القيادة والسيادة"}, {"file": "planet_gamma.html", "name": "كوكب غاما", "icon": "🟢", "color": "#10b981", "role": "البيداغوجيا والتسيير الذكي"}, {"file": "planet_beta.html", "name": "كوكب بيتا", "icon": "🔷", "color": "#38bdf8", "role": "التشفير والأمن الدفاعي"}, {"file": "planet_delta.html", "name": "كوكب دالتا", "icon": "🟣", "color": "#a78bfa", "role": "التحليل والخوارزميات"}, {"file": "planet_shield.html", "name": "كوكب الدرع", "icon": "🛡️", "color": "#f59e0b", "role": "الدفاع السيبراني المتقدم"}, {"file": "gamma_moon_ai.html", "name": "قمر غاما AI", "icon": "🌙", "color": "#818cf8", "role": "الذكاء الاصطناعي التحليلي"}, {"file": "star_ledger.html", "name": "سجل النجوم", "icon": "⛓️", "color": "#fb7185", "role": "سلسلة الهاش والتحقق"}];
  const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const me = PLANETS.find(p => p.file === page) || null;
  const bc = (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel(BUS_NAME) : null;

  function loadPeers() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch { return {}; }
  }
  function savePeers(peers) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(peers)); } catch {}
  }
  function getMfa() {
    try {
      return !!(window.SovereignGuard && window.SovereignGuard.hasValidMfaSession()) ||
             !!(window.SolarSecurity && window.SolarSecurity.hasMfaOwnerSession && window.SolarSecurity.hasMfaOwnerSession());
    } catch { return false; }
  }
  function moduleCount() {
    return [
      !!window.SolarCore,
      !!window.SolarRegistry,
      !!window.SolarSecurity,
      !!window.SovereignGuard,
      true
    ].filter(Boolean).length;
  }

  function emitHeartbeat(kind) {
    const msg = {
      type: kind || 'HEARTBEAT',
      file: page,
      name: me ? me.name : page,
      version: VERSION,
      mfa: getMfa(),
      modules: moduleCount(),
      ts: Date.now()
    };
    const peers = loadPeers();
    peers[page] = msg;
    savePeers(peers);
    if (bc) { try { bc.postMessage(msg); } catch {} }
    return msg;
  }

  if (bc) {
    bc.addEventListener('message', (ev) => {
      const d = ev && ev.data;
      if (!d || !d.file) return;
      const peers = loadPeers();
      peers[d.file] = d;
      savePeers(peers);
      if (d.type === 'PING') emitHeartbeat('PONG');
      if (typeof window.__onGalaxySync === 'function') {
        try { window.__onGalaxySync(d, peers); } catch {}
      }
    });
  }

  function mountPlanetHud() {
    if (!me || document.getElementById('galaxy-planet-hud')) return;
    const bar = document.createElement('div');
    bar.id = 'galaxy-planet-hud';
    bar.setAttribute('dir', 'rtl');
    bar.style.cssText = [
      'position:relative', 'z-index:9999',
      'display:flex', 'flex-wrap:wrap', 'align-items:center', 'justify-content:space-between',
      'gap:8px', 'padding:8px 14px',
      'background:linear-gradient(90deg,rgba(4,9,20,0.96),rgba(10,22,42,0.94))',
      `border-bottom:2px solid ${me.color}`,
      'box-shadow:0 6px 24px rgba(0,0,0,0.45)',
      'font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif',
      'font-size:12px', 'color:#e6f1ff'
    ].join(';');

    const links = PLANETS.map(p => {
      const act = p.file === me.file;
      return `<a href="${p.file}" style="padding:4px 9px;border-radius:999px;text-decoration:none;white-space:nowrap;font-weight:${act ? '700' : '500'};color:${act ? '#040812' : '#cbd5e1'};background:${act ? p.color : 'rgba(30,41,59,0.72)'};border:1px solid ${act ? p.color : 'rgba(148,163,184,0.25)'};">${p.icon} ${p.name}</a>`;
    }).join('');

    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:rgba(16,185,129,0.16);border:1px solid rgba(16,185,129,0.45);color:#6ee7b7;font-weight:700;">● متزامن</span>
        <strong style="color:${me.color};">${me.icon} ${me.name}</strong>
        <span style="color:#94a3b8;">${me.role}</span>
        <span style="color:#38bdf8;font-weight:700;">${VERSION}</span>
      </div>
      <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
        ${links}
        <a href="galaxy_sync_hub.html" style="padding:4px 9px;border-radius:999px;text-decoration:none;background:rgba(167,139,250,0.2);border:1px solid rgba(167,139,250,0.5);color:#ddd6fe;font-weight:700;">🪐 مركز التوازي</a>
        <a href="sovereign_command.html" style="padding:4px 9px;border-radius:999px;text-decoration:none;background:rgba(14,165,233,0.2);border:1px solid rgba(56,189,248,0.5);color:#7dd3fc;font-weight:700;">🛰️ السيادة</a>
      </div>`;
    document.body.insertBefore(bar, document.body.firstChild);
  }

  function init() {
    emitHeartbeat('HEARTBEAT');
    mountPlanetHud();
    setInterval(() => emitHeartbeat('HEARTBEAT'), 30000);
  }
  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init, { once: true });

  
  /* V26.0 AEGIS: pause requestAnimationFrame loops when tab is hidden (battery & CPU guard) */
  if (!window.__aegisRafThrottle && typeof window.requestAnimationFrame === 'function') {
    window.__aegisRafThrottle = true;
    const _origRAF = window.requestAnimationFrame.bind(window);
    const _queued = [];
    window.requestAnimationFrame = function(cb) {
      if (document.hidden) { _queued.push(cb); return 0; }
      return _origRAF(cb);
    };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && _queued.length) {
        const batch = _queued.splice(0, _queued.length);
        batch.forEach(fn => _origRAF(fn));
      }
    });
  }

  window.GalaxySync = { version: VERSION, planets: PLANETS, emitHeartbeat, loadPeers, pingAll: () => emitHeartbeat('PING') };
})();
