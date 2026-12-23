/* Gamma V124 — Command Center (مركز القيادة): شاشة قيادة كاملة للعروض والاجتماعات. قراءة فقط. Alt+C للفتح. */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safe = fn => { try { return fn(); } catch (e) { console.warn("[v124]", e); } };
  const S = () => (typeof state !== "undefined" && state) || {};
  const toNum = v => Math.max(0, Number(String(v ?? "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[٫,]/g, ".")) || 0);
  const allowed = () => typeof currentUser !== "undefined" && !!currentUser && !currentUser.instScope && !(typeof isPortal === "function" && isPortal()) && !document.querySelector("#login-screen:not(.hidden)");
  const reduce = matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hue = p => Math.round(Math.max(0, Math.min(100, p)) * 1.35);

  function data() {
    const st = S(), staff = st.staff || [];
    const rows = (st.institutions || []).filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A")).map(i => {
      const a = staff.filter(x => x.instId === i.id), req = a.reduce((t, x) => t + toNum(x.requiredHours), 0), done = a.reduce((t, x) => t + toNum(x.completedHours), 0);
      return { id: i.id, name: i.name || "—", n: a.length, req, done, pct: a.length && req ? Math.round(Math.min(1, done / req) * 100) : null };
    });
    const R = rows.reduce((t, r) => ({ req: t.req + r.req, done: t.done + r.done, n: t.n + r.n }), { req: 0, done: 0, n: 0 });
    const withData = rows.filter(r => r.pct != null);
    let hist = []; safe(() => { const h = JSON.parse(localStorage.getItem("v106_hist") || "{}"); hist = Object.keys(h).sort().map(k => { const v = Object.values(h[k]); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; }).filter(v => v != null); });
    const pct = R.req ? Math.round(Math.min(1, R.done / R.req) * 100) : 0; hist.push(pct);
    const plan = safe(() => (window.__v102 && window.__v102.plan().items) || []) || [];
    return { rows, R, pct, withData, hist: hist.slice(-16), plan, behind: [...withData].sort((a, b) => a.pct - b.pct).slice(0, 6), best: [...withData].sort((a, b) => b.pct - a.pct).slice(0, 3), none: rows.filter(r => r.pct == null).length, needs: withData.filter(r => r.pct < 50).length };
  }

  const css = document.createElement("style");
  css.textContent = `
  #v124-cc{position:fixed;inset:0;z-index:2147482000;display:none;overflow:auto;direction:rtl;color:#e8eefc;font-family:"Noto Kufi Arabic","Segoe UI",Tahoma,"DejaVu Sans",system-ui,sans-serif;
    background:radial-gradient(1200px 600px at 85% -10%,rgba(45,212,191,.16),transparent 60%),radial-gradient(900px 500px at 5% 105%,rgba(245,196,81,.13),transparent 55%),#050b1a}
  #v124-cc.open{display:block}#v124-cc:before{content:"";position:fixed;inset:0;pointer-events:none;background-image:linear-gradient(rgba(148,163,184,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,.045) 1px,transparent 1px);background-size:44px 44px;mask-image:radial-gradient(ellipse at center,#000 30%,transparent 78%)}
  .cc{position:relative;max-width:1500px;margin:0 auto;padding:clamp(12px,2vw,26px)}
  .cc-top{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:clamp(12px,1.6vw,20px)}
  .cc-title{display:flex;align-items:center;gap:14px}.cc-crest{width:54px;height:54px;border-radius:16px;display:grid;place-items:center;font-size:26px;background:linear-gradient(145deg,#f5c451,#b7791f);box-shadow:0 0 0 1px rgba(245,196,81,.5),0 10px 30px rgba(245,196,81,.25);color:#2a1a00}
  .cc-title h1{margin:0;font-size:clamp(18px,2.2vw,28px);font-weight:800;letter-spacing:.2px;background:linear-gradient(90deg,#fff,#f5d68a);-webkit-background-clip:text;background-clip:text;color:transparent}
  .cc-title p{margin:2px 0 0;font-size:12px;color:#8da2c4}.cc-clock{text-align:left;direction:ltr}.cc-clock b{display:block;font-size:clamp(24px,3vw,38px);font-weight:800;font-variant-numeric:tabular-nums;color:#f5d68a;text-shadow:0 0 24px rgba(245,196,81,.35)}
  .cc-clock span{font-size:12px;color:#8da2c4;direction:rtl;display:block}.cc-ctl{display:flex;gap:8px;flex-wrap:wrap}
  .cc-btn{background:rgba(15,27,55,.7);color:#e8eefc;border:1px solid rgba(148,163,184,.25);border-radius:12px;padding:9px 14px;font:inherit;font-size:13px;cursor:pointer;backdrop-filter:blur(8px);transition:.2s}.cc-btn:hover{border-color:#f5c451;transform:translateY(-1px)}.cc-btn.on{background:linear-gradient(135deg,#f5c451,#d99a1c);color:#2a1a00;border-color:#f5c451;font-weight:800}
  .cc-grid{display:grid;gap:clamp(10px,1.3vw,18px);grid-template-columns:repeat(12,1fr)}
  .cc-card{background:linear-gradient(160deg,rgba(18,32,64,.72),rgba(9,17,38,.72));border:1px solid rgba(148,163,184,.16);border-radius:20px;padding:clamp(14px,1.6vw,22px);backdrop-filter:blur(14px);box-shadow:0 20px 50px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.05);transition:opacity .5s,transform .5s,box-shadow .5s;opacity:0;transform:translateY(14px)}
  #v124-cc.open .cc-card{opacity:1;transform:none}#v124-cc.pres .cc-card{opacity:.42}#v124-cc.pres .cc-card.spot{opacity:1;transform:scale(1.012);box-shadow:0 0 0 1px rgba(245,196,81,.55),0 0 60px rgba(245,196,81,.18),0 20px 50px rgba(0,0,0,.4)}
  .cc-card h2{margin:0 0 12px;font-size:14px;font-weight:700;color:#aab9d6;display:flex;align-items:center;gap:8px}.cc-card h2 i{font-style:normal;color:#f5c451}
  .k{grid-column:span 3;display:flex;align-items:center;gap:16px}.k .ring{flex:none;width:clamp(86px,8vw,112px);height:clamp(86px,8vw,112px);position:relative}.ring svg{width:100%;height:100%;transform:rotate(-90deg);overflow:visible}
  .ring .bg{stroke:rgba(148,163,184,.16)}.ring .fg{transition:stroke-dashoffset 1.6s cubic-bezier(.2,.8,.2,1);filter:drop-shadow(0 0 7px currentColor)}.ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:clamp(16px,1.7vw,22px);font-weight:800;font-variant-numeric:tabular-nums}
  .k .num{font-size:clamp(28px,3.2vw,46px);font-weight:800;line-height:1;font-variant-numeric:tabular-nums}.k .lbl{font-size:13px;color:#aab9d6;margin-top:6px}.k .sub{font-size:11.5px;color:#7f93b6;margin-top:3px}
  .heat{grid-column:span 8}.side{grid-column:span 4;display:flex;flex-direction:column;gap:clamp(10px,1.3vw,18px)}.side .cc-card{flex:1}
  .tiles{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(118px,1fr))}
  .t{position:relative;border-radius:13px;padding:10px 10px 9px;min-height:78px;cursor:pointer;overflow:hidden;border:1px solid rgba(255,255,255,.08);transition:.2s;animation:ccin .5s both}
  .t:hover{transform:translateY(-3px) scale(1.03);z-index:2;border-color:rgba(255,255,255,.5)}.t span{display:block;font-size:11px;line-height:1.45;max-height:2.9em;overflow:hidden;color:rgba(255,255,255,.92)}.t b{display:block;margin-top:5px;font-size:20px;font-weight:800;font-variant-numeric:tabular-nums}.t.nd{background:repeating-linear-gradient(45deg,rgba(148,163,184,.08),rgba(148,163,184,.08) 6px,transparent 6px,transparent 12px);color:#8da2c4;border:1px dashed rgba(148,163,184,.3)}.t.nd b{font-size:13px;font-weight:600}
  @keyframes ccin{from{opacity:0;transform:translateY(10px) scale(.96)}}
  .bar{margin-bottom:11px}.bar .l{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;margin-bottom:5px}.bar .l span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bar .l b{font-variant-numeric:tabular-nums}.bar .tr{height:9px;border-radius:9px;background:rgba(148,163,184,.14);overflow:hidden}.bar .tr i{display:block;height:100%;border-radius:9px;width:0;transition:width 1.3s cubic-bezier(.2,.8,.2,1)}
  .trend{grid-column:span 7}.tick{grid-column:span 5}.trend svg{width:100%;height:150px;display:block}.hint{font-size:12px;color:#7f93b6}
  .tk{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid rgba(148,163,184,.12);font-size:12.5px;line-height:1.7}.tk:first-of-type{border-top:0}.tk em{font-style:normal;font-size:10.5px;padding:1px 9px;border-radius:99px;white-space:nowrap;margin-top:2px}.e1{background:rgba(251,113,133,.18);color:#fda4af}.e2{background:rgba(251,191,36,.16);color:#fcd34d}.e3{background:rgba(96,165,250,.16);color:#93c5fd}
  .cc-foot{text-align:center;color:#5f7396;font-size:11px;margin-top:16px}
  @media(max-width:1000px){.k{grid-column:span 6}.heat,.side,.trend,.tick{grid-column:span 12}.side{flex-direction:column}}@media(max-width:520px){.k{grid-column:span 12}.cc-clock{text-align:right}}
  @media(prefers-reduced-motion:reduce){#v124-cc *{animation:none!important;transition:none!important}}
  #v124-hero{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;padding:14px 18px;border-radius:16px;cursor:pointer;direction:rtl;color:#fff;background:linear-gradient(120deg,rgba(245,196,81,.18),rgba(45,212,191,.14));border:1px solid rgba(245,196,81,.45);font-weight:700;font-size:14px}#v124-hero:hover{filter:brightness(1.15)}#v124-hero small{opacity:.75;font-weight:400}
  @media print{#v124-cc,#v124-hero{display:none!important}}`;
  document.head.appendChild(css);

  const ring = (id, p, col) => `<div class="ring"><svg viewBox="0 0 100 100"><defs><linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col[0]}"/><stop offset="1" stop-color="${col[1]}"/></linearGradient></defs><circle class="bg" cx="50" cy="50" r="42" fill="none" stroke-width="9"/><circle class="fg" data-p="${p}" cx="50" cy="50" r="42" fill="none" stroke="url(#g${id})" style="color:${col[0]}" stroke-width="9" stroke-linecap="round" stroke-dasharray="263.9" stroke-dashoffset="263.9"/></svg><b><span data-count="${p}" data-suf="%">0%</span></b></div>`;
  function trend(h) {
    if (h.length < 2) return `<div class="hint" style="padding:46px 0;text-align:center">يتشكل المنحنى مع تراكم القياسات الأسبوعية (تحتاج قياسين على الأقل).</div>`;
    const W = 600, H = 150, px = i => 18 + i / (h.length - 1) * (W - 36), py = v => H - 18 - v / 100 * (H - 38), pts = h.map((v, i) => `${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(" ");
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="gt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2dd4bf" stop-opacity=".45"/><stop offset="1" stop-color="#2dd4bf" stop-opacity="0"/></linearGradient></defs>${[0, 50, 100].map(v => `<line x1="14" x2="${W - 14}" y1="${py(v)}" y2="${py(v)}" stroke="rgba(148,163,184,.16)" stroke-dasharray="3 5"/><text x="2" y="${py(v) + 3}" fill="#6a7fa3" font-size="9">${v}</text>`).join("")}<polygon points="${px(0)},${H - 18} ${pts} ${px(h.length - 1)},${H - 18}" fill="url(#gt)"/><polyline points="${pts}" fill="none" stroke="#2dd4bf" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" style="filter:drop-shadow(0 0 6px #2dd4bf)"/><circle cx="${px(h.length - 1)}" cy="${py(h[h.length - 1])}" r="4.5" fill="#f5c451" stroke="#050b1a" stroke-width="2"/></svg>`;
  }
  const bars = (arr, good) => arr.map(r => `<div class="bar"><div class="l"><span title="${esc(r.name)}">${esc(r.name)}</span><b style="color:hsl(${hue(r.pct)} 75% 62%)">${r.pct}%</b></div><div class="tr"><i data-w="${r.pct}" style="background:linear-gradient(90deg,hsl(${hue(r.pct) - 12} 75% 46%),hsl(${hue(r.pct)} 78% 58%))"></i></div></div>`).join("") || `<div class="hint">لا بيانات بعد.</div>`;

  let el, timer, clock, spotT, spotI = 0;
  function build() {
    const d = data(), now = new Date();
    el.innerHTML = `<div class="cc"><div class="cc-top"><div class="cc-title"><div class="cc-crest">🏛</div><div><h1>مركز القيادة — ولاية تيارت (14)</h1><p>مديرية التكوين والتعليم المهنيين • نسخة النظام v${esc(window.VOCTECH_VERSION || "")}</p></div></div>
      <div class="cc-clock"><b id="cc-time">--:--:--</b><span id="cc-date"></span></div>
      <div class="cc-ctl"><button class="cc-btn" data-a="pres" id="cc-pres">▶ وضع العرض</button><button class="cc-btn" data-a="full">⛶ ملء الشاشة</button><button class="cc-btn" data-a="close">✕ إغلاق</button></div></div>
    <div class="cc-grid">
      <div class="cc-card k">${ring("a", d.pct, ["#2dd4bf", "#34d399"])}<div><div class="lbl">إنجاز القطاع</div><div class="sub">${d.R.done} من ${d.R.req} ساعة</div></div></div>
      <div class="cc-card k"><div><div class="num" data-count="${d.R.n}">0</div><div class="lbl">أساتذة وعمال</div><div class="sub">في ${d.withData.length} مؤسسة مسجّلة</div></div></div>
      <div class="cc-card k"><div><div class="num" style="color:${d.needs ? "#fb7185" : "#34d399"}" data-count="${d.needs}">0</div><div class="lbl">مؤسسات تحت 50%</div><div class="sub">${d.needs ? "تحتاج تدخلاً عاجلاً" : "لا مؤسسة في الخطر"}</div></div></div>
      <div class="cc-card k"><div><div class="num" style="color:${d.none ? "#fbbf24" : "#34d399"}" data-count="${d.none}">0</div><div class="lbl">مؤسسات بلا بيانات</div><div class="sub">من ${d.rows.length} مؤسسة</div></div></div>
      <div class="cc-card heat"><h2><i>◈</i> خريطة حرارة المؤسسات <span class="hint">(اضغط مؤسسة لفتح ملفها)</span></h2><div class="tiles">${[...d.rows].sort((a, b) => (a.pct ?? -1) - (b.pct ?? -1)).map((r, i) => r.pct == null ? `<div class="t nd" style="animation-delay:${i * 18}ms" data-id="${esc(r.id)}" title="${esc(r.name)} — لا بيانات"><span>${esc(r.name)}</span><b>لا بيانات</b></div>` : `<div class="t" style="animation-delay:${i * 18}ms;background:linear-gradient(150deg,hsl(${hue(r.pct)} 70% 30%),hsl(${hue(r.pct) + 8} 72% 22%));box-shadow:inset 0 0 0 1px hsl(${hue(r.pct)} 80% 55% / .35),0 6px 18px hsl(${hue(r.pct)} 80% 30% / .25)" data-id="${esc(r.id)}" title="${esc(r.name)}: ${r.pct}% (${r.done}/${r.req} س)"><span>${esc(r.name)}</span><b>${r.pct}%</b></div>`).join("") || '<div class="hint">لا مؤسسات.</div>'}</div></div>
      <div class="side"><div class="cc-card"><h2><i>▼</i> الأكثر تأخراً</h2>${bars(d.behind)}</div><div class="cc-card"><h2><i>▲</i> الأفضل أداءً</h2>${bars(d.best)}</div></div>
      <div class="cc-card trend"><h2><i>∿</i> اتجاه الإنجاز <span class="hint">(متوسط المؤسسات، قياس أسبوعي)</span></h2>${trend(d.hist)}</div>
      <div class="cc-card tick"><h2><i>⚑</i> إجراءات الأسبوع المقترحة</h2>${d.plan.slice(0, 5).map(x => `<div class="tk"><em class="${x.kind === "زيارة" ? "e1" : x.kind === "مراسلة" ? "e2" : "e3"}">${esc(x.kind)}</em><div><b>${esc(x.inst)}</b><br><span class="hint">${esc(String(x.text).slice(0, 110))}</span></div></div>`).join("") || '<div class="hint">لا إجراءات مقترحة: الوضع مستقر ✅</div>'}</div>
    </div><div class="cc-foot">آخر تحديث ${esc(now.toLocaleTimeString("ar-DZ", { hour12: false }))} • Alt+C للفتح والإغلاق • Esc للخروج</div></div>`;
    const cards = [...el.querySelectorAll(".cc-card")]; cards.forEach((c, i) => { c.style.transitionDelay = i * 70 + "ms"; });
    requestAnimationFrame(() => requestAnimationFrame(() => animate()));
  }
  function animate() {
    el.querySelectorAll(".fg").forEach(c => { c.style.strokeDashoffset = (263.9 * (1 - (+c.dataset.p || 0) / 100)).toFixed(1); });
    el.querySelectorAll(".tr i").forEach(i => { i.style.width = i.dataset.w + "%"; });
    el.querySelectorAll("[data-count]").forEach(n => { const to = +n.dataset.count || 0, suf = n.dataset.suf || "", t0 = performance.now(), dur = reduce ? 1 : 1400; const step = t => { const k = Math.min(1, (t - t0) / dur); n.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + suf; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); });
  }
  const tickClock = () => { const t = new Date(), a = $("#cc-time"), b = $("#cc-date"); if (a) a.textContent = t.toLocaleTimeString("en-GB"); if (b) b.textContent = t.toLocaleDateString("ar-DZ", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); };
  function present(on) {
    el.classList.toggle("pres", on); const b = $("#cc-pres"); if (b) { b.classList.toggle("on", on); b.textContent = on ? "⏸ إيقاف العرض" : "▶ وضع العرض"; }
    clearInterval(spotT); el.querySelectorAll(".spot").forEach(c => c.classList.remove("spot"));
    if (on) { const cards = () => [...el.querySelectorAll(".cc-card")].filter(c => !c.classList.contains("k") || true), go = () => { const c = [...el.querySelectorAll(".heat,.side>.cc-card,.trend,.tick,.k:first-child")]; el.querySelectorAll(".spot").forEach(x => x.classList.remove("spot")); if (c.length) { c[spotI++ % c.length].classList.add("spot"); } }; go(); spotT = setInterval(go, 7000); }
  }
  function open() {
    if (!allowed()) { safe(() => typeof showToast === "function" && showToast("مركز القيادة متاح للمستخدم المسجَّل دخوله وبصلاحية كاملة")); return; }
    if (!el) { el = document.createElement("div"); el.id = "v124-cc"; document.body.appendChild(el); el.addEventListener("click", onClick); }
    build(); el.classList.add("open"); document.body.style.overflow = "hidden"; tickClock(); clock = setInterval(tickClock, 1000); timer = setInterval(() => { if (el.classList.contains("open")) { const p = el.classList.contains("pres"); build(); if (p) present(true); } }, 45000);
  }
  function close() { if (!el) return; present(false); el.classList.remove("open", "pres"); document.body.style.overflow = ""; clearInterval(clock); clearInterval(timer); if (document.fullscreenElement) safe(() => document.exitFullscreen()); }
  function onClick(e) {
    const a = e.target.closest("[data-a]")?.dataset.a, t = e.target.closest(".t");
    if (a === "close") close(); else if (a === "pres") present(!el.classList.contains("pres"));
    else if (a === "full") { if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen && el.requestFullscreen(); }
    else if (t) { const id = t.dataset.id; close(); safe(() => { switchTab("institutions"); typeof openInstitutionProfile === "function" && openInstitutionProfile(id); }); }
  }
  addEventListener("keydown", e => { if (e.altKey && e.key.toLowerCase() === "c") { e.preventDefault(); el && el.classList.contains("open") ? close() : open(); } else if (e.key === "Escape" && el && el.classList.contains("open") && !document.fullscreenElement) close(); });

  function hero() {
    const host = $("#tab-dashboard"); let h = $("#v124-hero");
    if (!host || !allowed()) { if (h) h.remove(); return; }
    if (!h) { h = document.createElement("div"); h.id = "v124-hero"; h.innerHTML = `<span>🛰 مركز القيادة <small>— شاشة عرض كاملة للاجتماعات: حلقات الإنجاز، خريطة حرارة المؤسسات، الاتجاه والإجراءات</small></span><span>فتح ◂ <small>Alt+C</small></span>`; h.addEventListener("click", open); host.prepend(h); }
  }
  if (typeof window.switchTab === "function") { const o = window.switchTab; window.switchTab = function (t) { const r = o.apply(this, arguments); if (t === "dashboard") safe(hero); return r; }; }
  setTimeout(() => safe(hero), 2200);
  window.__v124 = { open, close, data, present };
})();
