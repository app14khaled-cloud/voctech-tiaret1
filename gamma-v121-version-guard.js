/* Gamma V121 — Version Guard: رقم إصدار واحد صادق + فحص التحديث من الخادم + تحديث إجباري + إخفاء أدوات الإدارة عن شاشة الدخول. */
(() => {
  "use strict";
  const VERSION = "133", BUILD = "2026-12-22"; // تُحدَّث تلقائياً بـ tools/bump_version.py
  window.VOCTECH_VERSION = VERSION; window.VOCTECH_BUILD = BUILD;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safe = fn => { try { return fn(); } catch (e) { console.warn("[v121]", e); } };
  const FABS = ["v103-fab", "v116-fab", "v99-fab-btn", "v86-fab-shield", "nexus-core-launch", "v124-cmd-fab"];
  const HIDE = [...FABS, "v103-modal", "v104-modal", "v109-modal", "v116-studio-modal", "v124-cmd-modal", "v80-creative-modal", "v90-omega-modal", "v90-portal-links-modal",
    "v91-organism-canvas", "v91-organism-hud", "v91-organism-hint", "v91-organism-card", "v93-pulse-overlay", "v94-audit-overlay", "v95-oracle-overlay", "v96-hub-modal",
    "v97-ga-overlay", "v993-gap-modal", "v993-cmd-modal", "v79-radar-modal", "v84-rnfc-modal", "v85-cloud-modal", "v86-security-modal", "v88-links-modal"];

  const style = document.createElement("style");
  style.textContent = `${HIDE.map(i => `html[data-v121-lock="1"] #${i}`).join(",")},html[data-v121-lock="1"] [id$="-fab"],html[data-v121-lock="1"] [id$="-fab-btn"],html[data-v121-lock="1"] #nexus-core-launch,html[data-v121-lock="1"] #v116-studio-modal,html[data-v121-lock="1"] #v121-badge, #omega-security-trigger, #omega-security-console, #omega-privacy-curtain, #omega-v2-fab, #omega-v2-modal{display:none !important;visibility:hidden !important;pointer-events:none !important}
  #v121-badge, #omega-security-trigger, #omega-security-console, #omega-privacy-curtain, #omega-v2-fab, #omega-v2-modal{position:fixed;bottom:calc(4px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);z-index:2147483000;font:700 10.5px/1 system-ui,Tahoma,sans-serif;color:#cbd5e1;background:rgba(15,23,42,.82);border:1px solid rgba(148,163,184,.4);border-radius:999px;padding:4px 11px;cursor:pointer;direction:ltr;backdrop-filter:blur(6px)}
  #v121-badge, #omega-security-trigger, #omega-security-console, #omega-privacy-curtain, #omega-v2-fab, #omega-v2-modal.new{color:#111827;background:#fbbf24;border-color:#f59e0b;animation:v121p 1.4s infinite}@keyframes v121p{50%{box-shadow:0 0 0 6px rgba(251,191,36,.25)}}
  #v121-panel{position:fixed;inset:0;background:rgba(2,6,23,.7);display:none;align-items:center;justify-content:center;z-index:2147483001;padding:14px}#v121-panel.open{display:flex}
  .v121-box{width:min(440px,100%);background:#0f172a;color:#e2e8f0;border:1px solid #38bdf8;border-radius:16px;padding:16px;direction:rtl;font:13px/1.9 system-ui,Tahoma,sans-serif;max-height:88vh;overflow:auto}
  .v121-box h3{margin:0 0 8px;font-size:16px}.v121-row{display:flex;justify-content:space-between;gap:10px;border-top:1px solid #1e293b;padding:3px 0}.v121-row b{direction:ltr;text-align:left}
  .v121-b{background:#0369a1;color:#fff;border:0;border-radius:9px;padding:8px 13px;font:inherit;cursor:pointer;margin:8px 0 0 8px}.v121-b.w{background:#b45309}.v121-b.g{background:#334155}.ok{color:#4ade80}.bad{color:#f87171}.wn{color:#fbbf24}`;
  document.head.appendChild(style);

  const badge = document.createElement("div"); badge.id = "v121-badge"; badge.textContent = `v${VERSION} • ${BUILD}`; badge.title = "اضغط لفحص التحديث";
  const panel = document.createElement("div"); panel.id = "v121-panel";
  const mount = () => { if (!document.body) return; document.body.appendChild(badge); document.body.appendChild(panel); };
  document.body ? mount() : document.addEventListener("DOMContentLoaded", mount);

  // ---------- حالة القفل: لا أدوات إدارة أمام شاشة الدخول ----------
  const loginVisible = () => { const l = document.getElementById("login-screen"); if (!l) return false; if (l.classList.contains("hidden")) return false; const cs = getComputedStyle(l); return cs.display !== "none" && cs.visibility !== "hidden"; };
  const tick = () => {
    const locked = loginVisible();
    document.documentElement.dataset.v121Lock = locked ? "1" : "0";
    const lvb = document.getElementById("voctech-login-version-badge");
    if (lvb) {
      const sp = lvb.querySelector("span:last-child");
      if (sp && sp.textContent !== "V" + VERSION) sp.textContent = "V" + VERSION;
    }
    FABS.forEach(id => { const el = document.getElementById(id); if (!el) return; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.nodeValue.replace(/\bV\d{3}\b/g, "V" + VERSION); if (t !== n.nodeValue) n.nodeValue = t; } });
  };
  setInterval(() => safe(tick), 2000); safe(tick);
  try { const mo = new MutationObserver(() => safe(tick)), ls = document.getElementById("login-screen"); if (ls) mo.observe(ls, { attributes: true, attributeFilter: ["class", "style"] }); mo.observe(document.body, { childList: true }); } catch (_) {}

  // ---------- فحص الخادم ----------
  let server = { state: "checking" };
  async function check() {
    server = { state: "checking" }; paint();
    try {
      const r = await fetch(`./version.json?cb=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json(), sv = parseInt(j.version, 10), lv = parseInt(VERSION, 10);
      server = { state: sv > lv ? "newer" : sv < lv ? "older" : "same", v: j.version, build: j.build, notes: j.notes };
    } catch { server = { state: "offline" }; }
    paint(); return server;
  }
  async function info() {
    const keys = await (window.caches ? caches.keys() : Promise.resolve([])).catch(() => []);
    const regs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations().catch(() => []) : [];
    return { keys, regs, ctl: !!(navigator.serviceWorker && navigator.serviceWorker.controller) };
  }
  function paint() {
    badge.classList.toggle("new", server.state === "newer");
    badge.textContent = server.state === "newer" ? `⬆ v${server.v} متاحة — أنت على v${VERSION}` : `v${VERSION} • ${BUILD}`;
    if (!panel.classList.contains("open")) return;
    info().then(i => {
      const cacheOK = i.keys.some(k => k.endsWith("-v" + VERSION)), S = { checking: ["…جارٍ الفحص", "wn"], same: ["✅ أنت على أحدث نسخة", "ok"], newer: [`⬆ نسخة أحدث: v${esc(server.v)} (${esc(server.build || "")})`, "wn"], older: [`⚠ الخادم يقدّم v${esc(server.v)} أقدم من نسختك`, "bad"], offline: ["📴 تعذر الاتصال بالخادم", "bad"] }[server.state];
      panel.innerHTML = `<div class="v121-box"><h3>🧬 إصدار النظام</h3>
        <div class="v121-row"><span>النسخة الجارية في هذه الصفحة</span><b>v${VERSION}</b></div><div class="v121-row"><span>تاريخ البناء</span><b>${BUILD}</b></div>
        <div class="v121-row"><span>نسخة الخادم (GitHub)</span><b class="${S[1]}">${server.v ? "v" + esc(server.v) : "—"}</b></div><div class="v121-row"><span>الحالة</span><span class="${S[1]}">${S[0]}</span></div>
        <div class="v121-row"><span>Service Worker</span><b>${i.regs.length ? (i.ctl ? "مفعّل" : "مسجّل (لم يتحكم بعد)") : "غير مسجّل"}</b></div>
        <div class="v121-row"><span>كاش التطبيق</span><b class="${cacheOK ? "ok" : "wn"}">${i.keys.map(esc).join(" ، ") || "لا شيء"}</b></div>
        ${server.state === "newer" && server.notes ? `<div class="v121-row"><span>الجديد</span><span>${esc(server.notes)}</span></div>` : ""}
        ${i.keys.length && !cacheOK ? '<div class="wn">⚠ الكاش المحفوظ لا يطابق نسختك: اضغط «تحديث إجباري».</div>' : ""}
        <button class="v121-b" data-a="check">🔍 تحقق الآن</button><button class="v121-b w" data-a="force">⚡ تحديث إجباري</button><button class="v121-b g" data-a="close">إغلاق</button>
        <div style="opacity:.6;font-size:11px;margin-top:8px">التحديث الإجباري يمسح كاش الملفات ويعيد التحميل فقط؛ بياناتك المحفوظة (الأساتذة، المؤسسات، الإعدادات) لا تُمسّ.</div></div>`;
    });
  }
  async function force() {
    const regs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations().catch(() => []) : [];
    await Promise.all(regs.map(r => r.unregister().catch(() => 0)));
    const ks = window.caches ? await caches.keys().catch(() => []) : []; await Promise.all(ks.map(k => caches.delete(k).catch(() => 0)));
    api.reload();
  }
  const api = { VERSION, BUILD, check, force, reload: () => location.replace(location.pathname + "?r=" + Date.now()), tick, info };
  badge.addEventListener("click", () => { panel.classList.add("open"); paint(); check(); });
  panel.addEventListener("click", e => { const a = e.target.dataset.a; if (e.target === panel || a === "close") panel.classList.remove("open"); else if (a === "check") check(); else if (a === "force" && confirm("مسح كاش الملفات وإعادة التحميل الآن؟ لن تُحذف بياناتك.")) force(); });
  setTimeout(() => safe(check), 2500);
  window.__v121 = api;
})();
