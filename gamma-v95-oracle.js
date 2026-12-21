/* Gamma V95 — The Oracle (العرّاف — محرك التنبؤ الإحصائي Monte Carlo)
   Learned from Khaled's draft & completed for production:
   - Real 35 Tiaret institutions (POF7A excluded, zero fake demo data)
   - Runs 300 Monte Carlo trajectories × 180 days (6 months)
   - Fan chart (P5–P95 outer band, P25–P75 inner band, mean line)
   - 5 Intervention Scenarios + Custom Slider Tab + Voice Verdict + Close Button */
(() => {
  "use strict";

  const CFG = {
    N_SIM: 300,
    DAYS: 180,
    COLORS: { base: "#64748b", good: "#34d399", warn: "#f59e0b", bad: "#fb7185", gold: "#e5b869", blue: "#38bdf8", purple: "#a78bfa" }
  };

  const SCENARIOS = [
    { id: "none", title: "الوضع الحالي (بدون تدخل)", desc: "استمرار الوتيرة الحالية لمدة 6 أشهر", icon: "○", color: CFG.COLORS.base, delta: 0 },
    { id: "rebalance", title: "إعادة توزيع الأساتذة", desc: "توازن جزئي من المؤسسات الأعلى نحو الأضعف", icon: "♻️", color: CFG.COLORS.blue, delta: 0.05 },
    { id: "overtime", title: "ساعات إضافية منظّمة", desc: "+15% تغطية بيداغوجية للمؤسسات العاجزة", icon: "⏱️", color: CFG.COLORS.gold, delta: 0.04 },
    { id: "hire", title: "تعزيز التأطير / توظيف", desc: "سد العجز في المؤسسات دون 60%", icon: "👥", color: CFG.COLORS.good, delta: 0.075 },
    { id: "training", title: "برنامج تكوين 30 يوماً", desc: "تحسين مردودية التأطير القائم", icon: "🎓", color: CFG.COLORS.purple, delta: 0.03 }
  ];

  let overlay = null, cv = null, ctx = null;
  let currentScenarios = {}, baseTraj = null, activeScen = "hire", activeTab = "scenarios";
  let customDelta = 0.06, customStartDay = 18;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const num = (...v) => { for (const x of v) { const n = Number(x); if (!isNaN(n)) return n; } return 0; };

  function gauss() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function getCurrentState() {
    const insts = (typeof state !== "undefined" && state && Array.isArray(state.institutions))
      ? state.institutions.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"))
      : [];
    const staff = (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
    const perInst = insts.map(i => {
      const id = String(i.id ?? i.code ?? "");
      const own = staff.filter(s => String(s.instId ?? s.institutionId ?? s.institution ?? "") === id);
      const req = own.reduce((a, s) => a + num(s.requiredHours, s.required_h, s.req), 0);
      const done = own.reduce((a, s) => a + num(s.completedHours, s.completed_h, s.done), 0);
      return { id, name: i.name || i.code || id, ratio: req > 0 ? done / req : 0.5, req, done };
    });
    const totalReq = perInst.reduce((a, i) => a + i.req, 0);
    const totalDone = perInst.reduce((a, i) => a + i.done, 0);
    const health = totalReq > 0 ? totalDone / totalReq : 0.5;
    return { perInst, totalReq, totalDone, health, nInst: insts.length };
  }

  function simOne(st, days, interv) {
    const ratios = st.perInst.map(p => p.ratio);
    const traj = [st.health];
    const totalReq = st.totalReq || st.perInst.length || 1;
    for (let d = 0; d < days; d++) {
      let agg = 0;
      for (let i = 0; i < ratios.length; i++) {
        let r = ratios[i];
        const cap = st.perInst[i].req > 0 ? Math.min(1, st.perInst[i].done / Math.max(1, st.perInst[i].req) + 0.15) : 0.55;
        r += 0.0022 * (cap - r) + 0.00055 * (r > 0.7 ? 1 : r > 0.4 ? -0.3 : -1.0) + 0.01 * gauss() * Math.sqrt(1 + d / 70);
        if (interv && d >= interv.applyAt && d < interv.applyAt + 30) r += interv.delta / 30;
        r = Math.max(0, Math.min(1.25, r));
        ratios[i] = r;
        agg += st.totalReq > 0 ? r * st.perInst[i].req : r;
      }
      traj.push(agg / totalReq);
    }
    return traj;
  }

  function monteCarlo(st, interv, nSim) {
    const count = nSim || CFG.N_SIM;
    const trajs = [];
    for (let i = 0; i < count; i++) trajs.push(simOne(st, CFG.DAYS, interv));
    const res = [];
    for (let d = 0; d <= CFG.DAYS; d++) {
      const vals = trajs.map(t => t[d]).sort((a, b) => a - b);
      const q = p => vals[Math.min(count - 1, Math.floor(count * p))];
      res.push({ day: d, p5: q(0.05), p25: q(0.25), p50: q(0.5), p75: q(0.75), p95: q(0.95), mean: vals.reduce((a, b) => a + b, 0) / count });
    }
    return res;
  }

  function hexRgba(hex, a) {
    const h = hex.replace("#", "");
    return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
  }

  function drawViz() {
    if (!cv || !ctx || !baseTraj) return;
    const r = cv.parentElement.getBoundingClientRect();
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(240, r.width), H = Math.max(220, r.height);
    cv.width = W * DPR; cv.height = H * DPR;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pad = { l: 44, r: 20, t: 24, b: 32 };
    const xs = d => pad.l + (d / CFG.DAYS) * (W - pad.l - pad.r);
    const ys = v => H - pad.b - Math.min(1.2, Math.max(0, v)) / 1.2 * (H - pad.t - pad.b);

    // Grid + Y labels
    ctx.strokeStyle = "rgba(148,163,184,0.10)"; ctx.lineWidth = 1;
    ctx.font = "10px Cairo, system-ui"; ctx.fillStyle = "#94a3b8"; ctx.textAlign = "right";
    for (let p = 0; p <= 1; p += 0.2) {
      const y = ys(p);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
      ctx.fillText(Math.round(p * 100) + "%", pad.l - 6, y + 3);
    }
    ctx.textAlign = "center";
    for (let m = 0; m <= 6; m++) {
      const x = xs(m * 30);
      ctx.fillText(m === 0 ? "الآن" : `${m}ش`, x, H - 10);
    }

    const drawFan = (traj, col, alpha) => {
      ctx.beginPath();
      traj.forEach((pt, i) => i ? ctx.lineTo(xs(pt.day), ys(pt.p95)) : ctx.moveTo(xs(pt.day), ys(pt.p95)));
      for (let i = traj.length - 1; i >= 0; i--) ctx.lineTo(xs(traj[i].day), ys(traj[i].p5));
      ctx.closePath(); ctx.fillStyle = hexRgba(col, alpha); ctx.fill();

      ctx.beginPath();
      traj.forEach((pt, i) => i ? ctx.lineTo(xs(pt.day), ys(pt.p75)) : ctx.moveTo(xs(pt.day), ys(pt.p75)));
      for (let i = traj.length - 1; i >= 0; i--) ctx.lineTo(xs(traj[i].day), ys(traj[i].p25));
      ctx.closePath(); ctx.fillStyle = hexRgba(col, alpha * 1.9); ctx.fill();

      ctx.beginPath();
      traj.forEach((pt, i) => i ? ctx.lineTo(xs(pt.day), ys(pt.mean)) : ctx.moveTo(xs(pt.day), ys(pt.mean)));
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.stroke();
    };

    drawFan(baseTraj, CFG.COLORS.base, 0.14);
    const sel = currentScenarios[activeScen];
    if (sel && activeScen !== "none") drawFan(sel.traj, sel.color, 0.16);
  }

  function renderPanel() {
    const body = document.getElementById("v95-ora-body");
    if (!body || !baseTraj) return;
    if (activeTab === "custom") {
      body.innerHTML = `
        <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:10px">اضبط قوة التدخل وتوقيت بدئه لمحاكاة سيناريو مخصّص خلال 180 يوماً:</div>
        <div style="margin:12px 0">
          <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px"><span>أثر التدخل المتوقع</span><b style="color:#f5d694">+${Math.round(customDelta * 100)}%</b></div>
          <input type="range" min="1" max="20" value="${Math.round(customDelta * 100)}" oninput="v95UpdateCustom(this.value,null)" style="width:100%;accent-color:#e5b869"/>
        </div>
        <div style="margin:12px 0">
          <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px"><span>بداية التنفيذ (اليوم)</span><b style="color:#f5d694">اليوم ${customStartDay}</b></div>
          <input type="range" min="1" max="120" value="${customStartDay}" oninput="v95UpdateCustom(null,this.value)" style="width:100%;accent-color:#e5b869"/>
        </div>
        <button type="button" onclick="v95RunCustom()" style="width:100%;padding:9px;border-radius:11px;background:#e5b869;color:#060911;font-weight:800;border:none;cursor:pointer;font-size:12px">⚡ محاكاة السيناريو المخصّص</button>
      `;
      return;
    }

    const baseEnd = baseTraj[CFG.DAYS].mean;
    body.innerHTML = SCENARIOS.map(sc => {
      const data = currentScenarios[sc.id];
      const endMean = data ? data.traj[CFG.DAYS].mean : baseEnd;
      const diff = (endMean - baseEnd) * 100;
      const on = activeScen === sc.id;
      return `
        <div onclick="v95SelectScen('${sc.id}')" style="margin-bottom:8px;padding:10px 12px;border-radius:12px;cursor:pointer;background:${on ? "rgba(229,184,105,0.12)" : "#0c1322"};border:1px solid ${on ? "#e5b869" : "rgba(255,255,255,0.10)"}">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b style="font-size:12px;color:${on ? "#f5d694" : "#f8fafc"}">${sc.icon} ${esc(sc.title)}</b>
            <span style="font-size:11px;font-weight:800;color:${diff > 0.5 ? "#34d399" : "#94a3b8"}">${diff > 0 ? "+" : ""}${diff.toFixed(1)}%</span>
          </div>
          <div style="font-size:10.5px;color:#cbd5e1;margin-top:3px">${esc(sc.desc)}</div>
          <div style="font-size:10px;color:#94a3b8;margin-top:4px">المتوقع بعد 6 أشهر: <b style="color:${sc.color}">${Math.round(endMean * 100)}%</b></div>
        </div>
      `;
    }).join("");
  }

  window.v95SelectScen = (id) => { activeScen = id; renderPanel(); drawViz(); };
  window.v95SetTab = (t) => { activeTab = t; renderPanel(); };
  window.v95UpdateCustom = (d, s) => {
    if (d !== null) customDelta = Number(d) / 100;
    if (s !== null) customStartDay = Number(s);
    renderPanel();
  };
  window.v95RunCustom = () => {
    const st = getCurrentState();
    currentScenarios.custom = { traj: monteCarlo(st, { delta: customDelta, applyAt: customStartDay }, 200), color: "#38bdf8" };
    activeScen = "custom";
    drawViz();
  };

  window.v95SpeakVerdict = () => {
    if (!baseTraj) return;
    const cur = Math.round(baseTraj[0].mean * 100);
    const sel = currentScenarios[activeScen] || currentScenarios.none;
    const end = Math.round(sel.traj[CFG.DAYS].mean * 100);
    const txt = `تقرير العرّاف يا خالد: نسبة الإنجاز الحالية ${cur} بالمئة. بعد محاكاة مونت كارلو لمدة ستة أشهر، المتوقع مع السيناريو المختار هو ${end} بالمئة.`;
    if (typeof voiceEmpSay === "function") voiceEmpSay(txt, false);
  };

  window.v95RunOracle = () => {
    const st = getCurrentState();
    baseTraj = monteCarlo(st, null, 250);
    currentScenarios = { none: { traj: baseTraj, color: CFG.COLORS.base } };
    SCENARIOS.slice(1).forEach(sc => {
      currentScenarios[sc.id] = {
        traj: monteCarlo(st, { delta: sc.delta, applyAt: 18 }, 180),
        color: sc.color
      };
    });
    renderPanel();
    drawViz();
  };

  function ensureUI() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.id = "v95-oracle-overlay";
    overlay.setAttribute("dir", "rtl");
    overlay.style.cssText = "position:fixed;inset:0;z-index:10300;display:none;flex-direction:column;background:#04070d;color:#f1f5f9;font-family:Cairo,system-ui,sans-serif;overflow:hidden";
    overlay.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #1a2333;background:rgba(4,7,13,0.96);flex-wrap:wrap;gap:8px">
        <div>
          <div style="font-size:13.5px;font-weight:800;color:#f5d694">🔮 العرّاف — محرك التنبؤ الإحصائي (V95)</div>
          <div style="font-size:10px;color:#94a3b8">محاكاة مونت كارلو • 180 يوماً • مقارنة سيناريوهات القرار</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" onclick="v95SpeakVerdict()" style="background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#a7f3d0;padding:6px 11px;border-radius:9px;font-size:11px;font-weight:700;cursor:pointer">🔊 قراءة التوقّع</button>
          <button type="button" onclick="v95RunOracle()" style="background:rgba(229,184,105,0.16);border:1px solid rgba(229,184,105,0.45);color:#f5d694;padding:6px 11px;border-radius:9px;font-size:11px;font-weight:700;cursor:pointer">⟳ أعد المحاكاة</button>
          <button type="button" onclick="v95CloseOracle()" style="background:rgba(244,63,94,0.22);border:1px solid rgba(251,113,133,0.5);color:#fecdd3;padding:6px 11px;border-radius:9px;font-size:11px;font-weight:800;cursor:pointer">✕ إغلاق</button>
        </div>
      </div>
      <div style="flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));overflow:hidden;min-height:0">
        <div style="position:relative;min-height:240px"><canvas id="v95-fan" style="display:block;width:100%;height:100%"></canvas></div>
        <div style="background:#080d17;border-right:1px solid #1a2333;display:flex;flex-direction:column;overflow:hidden;min-height:0">
          <div style="display:flex;border-bottom:1px solid #1a2333">
            <button type="button" onclick="v95SetTab('scenarios')" style="flex:1;padding:10px;background:transparent;border:none;color:#f5d694;font-weight:800;font-size:11.5px;cursor:pointer">التدخلات</button>
            <button type="button" onclick="v95SetTab('custom')" style="flex:1;padding:10px;background:transparent;border:none;color:#94a3b8;font-weight:800;font-size:11.5px;cursor:pointer">مخصّص</button>
          </div>
          <div id="v95-ora-body" style="flex:1;overflow-y:auto;padding:12px"></div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    cv = document.getElementById("v95-fan");
    ctx = cv.getContext("2d");
  }

  window.v95OpenOracle = () => {
    ensureUI();
    overlay.style.display = "flex";
    setTimeout(window.v95RunOracle, 40);
  };
  window.v95CloseOracle = () => { if (overlay) overlay.style.display = "none"; };

  window.addEventListener("resize", () => { if (overlay && overlay.style.display !== "none") drawViz(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") window.v95CloseOracle(); });

  setTimeout(() => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v95BrainHook) {
      window.__v95BrainHook = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v95) {
          strip.dataset.v95 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('reports','v95OpenOracle')" class="px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/60 text-[10.5px] text-purple-200 font-extrabold">🔮 العرّاف (V95)</button>`);
        }
      };
    }
  }, 1250);
})();
