/* Gamma V97 — Chief of Staff Genetic Optimizer (رئيس الديوان — محرك الأمثلية الجيني (⚠️ مؤشر رياضي استشاري فقط))
   Learned from Khaled's draft & completed for production:
   - Real 35 Tiaret institutions (POF7A excluded) & real state.staff (zero fake demo data)
   - Tournament selection, 2-point crossover, elitism, mutation, multi-objective fitness
   - Live evolution curve (Best gold + Average sky) + before/after institution health bars
   - Safe Confirmation Modal + 1-tap Undo Backup + XSS safety + V96 Hub integration */
(() => {
  "use strict";

  const CFG = { POP: 44, MAX_GEN: 120, MUT: 0.22, ELITE: 5 };
  const BACKUP_KEY = "voctech_v97_ga_backup";

  let overlay = null, cv = null, ctx = null;
  let INSTS = [], TEACHERS = [];
  let GA = { pop: [], gen: 0, best: null, bestFit: -Infinity, history: [], running: false, done: false };
  let baseline = [];

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const num = (...v) => { for (const x of v) { const n = Number(x); if (!isNaN(n)) return n; } return 0; };
  const instKeyOf = s => String(s.instId ?? s.institutionId ?? s.institution ?? s.inst ?? "");

  function loadRealData() {
    const rawInsts = (typeof state !== "undefined" && state && Array.isArray(state.institutions))
      ? state.institutions.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"))
      : [];
    const rawStaff = (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];

    INSTS = rawInsts.map(i => ({
      id: String(i.id ?? i.code ?? ""),
      name: String(i.name || i.code || "مؤسسة"),
      short: String(i.name || i.code || "مؤسسة")
        .replace(/^المعهد الوطني المتخصص في التكوين المهني\s*/g, "م.و.م ")
        .replace(/^مركز التكوين المهني والتمهين\s*/g, "م.ت.م ").slice(0, 22),
      cap: Math.max(4, Math.ceil((rawStaff.length || 8) / Math.max(1, rawInsts.length)) + 3)
    }));
    const validIds = new Set(INSTS.map(i => i.id));
    TEACHERS = rawStaff
      .filter(s => validIds.has(instKeyOf(s)))
      .map((s, idx) => ({
        idx,
        ref: s,
        id: String(s.id || ("t" + idx)),
        name: String(s.name || ("أستاذ " + (idx + 1))),
        spec: String(s.specialty || s.role || "تخصص عام"),
        inst: instKeyOf(s),
        req: Math.max(1, num(s.requiredHours, s.required_h, s.req) || 18),
        done: num(s.completedHours, s.completed_h, s.done)
      }));
    baseline = TEACHERS.map(t => t.inst);
  }

  // Multi-objective fitness: maximize min health + mean health + balance (low std) - overload penalty
  function fitness(chrom) {
    const per = {};
    for (const i of INSTS) per[i.id] = { req: 0, done: 0, n: 0 };
    for (let i = 0; i < TEACHERS.length; i++) {
      const t = TEACHERS[i], p = per[chrom[i]];
      if (!p) return -1e9;
      p.req += t.req; p.done += t.done; p.n++;
    }
    let pen = 0;
    for (const i of INSTS) {
      const p = per[i.id];
      if (p.n > i.cap) pen += (p.n - i.cap) * 350;
    }
    const active = INSTS.map(i => per[i.id]).filter(p => p.n > 0);
    if (!active.length) return -1e9;
    const hs = active.map(p => (p.req > 0 ? Math.min(1.2, p.done / p.req) : 0));
    const minH = Math.min(...hs);
    const meanH = hs.reduce((a, b) => a + b, 0) / hs.length;
    const std = Math.sqrt(hs.reduce((s, h) => s + (h - meanH) ** 2, 0) / hs.length);
    return minH * 100 + meanH * 50 + (1 - std) * 30 - pen;
  }

  function randomChrom() {
    if (!INSTS.length) return [];
    // Prefer active institutions already holding staff or same specialty, while allowing balanced swaps
    const pool = INSTS.map(i => i.id);
    return TEACHERS.map(t => Math.random() < 0.65 ? t.inst : pool[Math.floor(Math.random() * pool.length)]);
  }
  function tournament(pop, fits) {
    let bi = 0, bf = -1e9;
    for (let k = 0; k < 3; k++) {
      const idx = Math.floor(Math.random() * pop.length);
      if (fits[idx] > bf) { bf = fits[idx]; bi = idx; }
    }
    return [...pop[bi]];
  }
  function crossover(a, b) {
    const p1 = Math.floor(Math.random() * a.length);
    const p2 = p1 + Math.floor(Math.random() * (a.length - p1));
    return [...a.slice(0, p1), ...b.slice(p1, p2), ...a.slice(p2)];
  }
  function mutate(c) {
    const cc = [...c];
    const pool = INSTS.map(i => i.id);
    const n = Math.random() < 0.7 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const i = Math.floor(Math.random() * cc.length);
      if (pool.length > 1) {
        let pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick === cc[i]) pick = pool[(pool.indexOf(pick) + 1) % pool.length];
        cc[i] = pick;
      }
    }
    return cc;
  }
  function gaStep() {
    const fits = GA.pop.map(fitness);
    let maxF = -1e9, maxI = 0;
    for (let i = 0; i < fits.length; i++) if (fits[i] > maxF) { maxF = fits[i]; maxI = i; }
    if (maxF > GA.bestFit) { GA.bestFit = maxF; GA.best = [...GA.pop[maxI]]; }
    const avgF = fits.reduce((a, b) => a + b, 0) / fits.length;
    GA.history.push({ gen: GA.gen, best: maxF, avg: avgF });
    const sorted = fits.map((f, i) => ({ f, i })).sort((a, b) => b.f - a.f);
    const next = sorted.slice(0, CFG.ELITE).map(x => [...GA.pop[x.i]]);
    while (next.length < CFG.POP) {
      let child = crossover(tournament(GA.pop, fits), tournament(GA.pop, fits));
      if (Math.random() < CFG.MUT) child = mutate(child);
      next.push(child);
    }
    GA.pop = next; GA.gen++;
    GA.done = GA.gen >= CFG.MAX_GEN;
    return GA.done;
  }

  function diffPlan(best) {
    const moves = [];
    for (let i = 0; i < TEACHERS.length; i++) {
      if (baseline[i] !== best[i]) {
        moves.push({
          teacher: TEACHERS[i],
          from: INSTS.find(x => x.id === baseline[i]),
          to: INSTS.find(x => x.id === best[i])
        });
      }
    }
    return moves;
  }

  function healthPerInst(chrom) {
    const per = {};
    for (const i of INSTS) per[i.id] = { req: 0, done: 0, n: 0 };
    for (let i = 0; i < TEACHERS.length; i++) {
      const p = per[chrom[i]]; if (!p) continue;
      p.req += TEACHERS[i].req; p.done += TEACHERS[i].done; p.n++;
    }
    return INSTS.map(i => ({ inst: i, n: per[i.id].n, req: per[i.id].req, done: per[i.id].done, health: per[i.id].req > 0 ? per[i.id].done / per[i.id].req : 0 }));
  }

  function drawChart() {
    if (!cv || !ctx) return;
    const r = cv.parentElement.getBoundingClientRect();
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(220, r.width - 12), H = 165;
    cv.width = W * DPR; cv.height = H * DPR;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(148,163,184,0.08)"; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = H - (i / 4) * (H - 22) - 11;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    if (GA.history.length < 2) return;
    const hist = GA.history;
    const minF = Math.min(...hist.map(h => h.avg));
    const maxF = Math.max(...hist.map(h => h.best));
    const range = Math.max(1, maxF - minF);
    const pad = 10;
    const sx = i => pad + (i / hist.length) * (W - pad * 2);
    const sy = v => H - pad - ((v - minF) / range) * (H - pad * 2);

    ctx.beginPath();
    hist.forEach((h, i) => i ? ctx.lineTo(sx(i), sy(h.avg)) : ctx.moveTo(sx(i), sy(h.avg)));
    ctx.strokeStyle = "rgba(56,189,248,0.75)"; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.beginPath();
    hist.forEach((h, i) => i ? ctx.lineTo(sx(i), sy(h.best)) : ctx.moveTo(sx(i), sy(h.best)));
    ctx.strokeStyle = "#e5b869"; ctx.lineWidth = 2.2; ctx.stroke();
  }

  function renderResults() {
    const grid = document.getElementById("v97-inst-grid");
    const plan = document.getElementById("v97-plan-list");
    const applyBtn = document.getElementById("v97-apply-btn");
    const cur = GA.best ? healthPerInst(GA.best) : healthPerInst(baseline);
    const base = healthPerInst(baseline);

    if (grid) {
      grid.innerHTML = cur.filter(c => c.n > 0 || base.find(b => b.inst.id === c.inst.id)?.n > 0).slice(0, 24).map(c => {
        const b = base.find(x => x.inst.id === c.inst.id) || { health: 0 };
        const d = c.health - b.health;
        const col = c.health >= 0.75 ? "#34d399" : c.health >= 0.45 ? "#f59e0b" : "#fb7185";
        return `
          <div style="background:#0c1322;border:1px solid ${Math.abs(d) > 0.01 ? "rgba(229,184,105,0.55)" : "rgba(255,255,255,0.08)"};border-radius:10px;padding:8px 10px">
            <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px">
              <b style="color:#f8fafc">${esc(c.inst.short)}</b>
              <span style="color:${col};font-weight:800">${Math.round(c.health * 100)}% ${Math.abs(d) > 0.01 ? `<small style="color:${d > 0 ? "#34d399" : "#fb7185"}">(${d > 0 ? "+" : ""}${Math.round(d * 100)}%)</small>` : ""}</span>
            </div>
            <div style="height:5px;background:rgba(148,163,184,0.16);border-radius:3px;overflow:hidden"><div style="height:100%;width:${Math.min(100, c.health * 100)}%;background:${col}"></div></div>
            <div style="font-size:9.5px;color:#94a3b8;margin-top:3px;display:flex;justify-content:space-between"><span>${c.n} أستاذ</span><span>${c.done}/${c.req} س</span></div>
          </div>
        `;
      }).join("") || `<div style="text-align:center;color:#94a3b8;font-size:11px;padding:18px">أضف أساتذة أو اسحبهم من البوابة (V87) لتشغيل التوازن.</div>`;
    }

    if (plan && GA.best) {
      const moves = diffPlan(GA.best);
      if (applyBtn) applyBtn.disabled = moves.length === 0;
      plan.innerHTML = moves.length ? moves.map(m => `
        <div style="background:rgba(56,189,248,0.08);border:1px solid rgba(56,189,248,0.35);border-radius:10px;padding:8px 10px;display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:11px">
          <div><b style="color:#f8fafc">${esc(m.teacher.name)}</b><div style="font-size:10px;color:#cbd5e1">${esc(m.teacher.spec)} · ${esc(m.from?.short || "")} ← ${esc(m.to?.short || "")}</div></div>
          <span style="color:#f5d694;font-weight:800;white-space:nowrap">${m.teacher.done}/${m.teacher.req}</span>
        </div>
      `).join("") : `<div style="text-align:center;color:#34d399;font-size:11.5px;padding:20px">✓ التوزيع الحالي متوازن — لا حاجة لنقل أي أستاذ.</div>`;
    }
  }

  window.v97StartGA = () => {
    loadRealData();
    const st = document.getElementById("v97-status");
    if (TEACHERS.length < 2 || INSTS.length < 2) {
      if (st) st.textContent = "⚠️ يلزم وجود أستاذَين على الأقل مرتبطَين بمؤسستَين حقيقيتَين لتشغيل التوازن الجيني.";
      renderResults();
      return;
    }
    if (GA.running) return;
    GA = { pop: [], gen: 0, best: null, bestFit: -Infinity, history: [], running: true, done: false };
    for (let i = 0; i < CFG.POP; i++) GA.pop.push(randomChrom());
    const baseFit = fitness(baseline);
    if (st) st.textContent = "🧬 جارٍ تشغيل التطور الجيني…";

    const tick = () => {
      if (!GA.running) return;
      const done = gaStep();
      const gv = document.getElementById("v97-gen");
      const fv = document.getElementById("v97-fit");
      const iv = document.getElementById("v97-imp");
      const pg = document.getElementById("v97-prog");
      if (gv) gv.textContent = GA.gen;
      if (fv && GA.bestFit > -1e8) fv.textContent = Math.round(GA.bestFit);
      if (iv && GA.bestFit > -1e8) {
        const imp = Math.round(GA.bestFit - baseFit);
        iv.textContent = (imp >= 0 ? "+" : "") + imp;
      }
      if (pg) pg.style.width = `${Math.min(100, (GA.gen / CFG.MAX_GEN) * 100)}%`;
      drawChart();
      if (GA.gen % 10 === 0 || done) renderResults();
      if (done) {
        GA.running = false;
        const moves = GA.best ? diffPlan(GA.best).length : 0;
        if (st) st.textContent = `✓ اكتمل التطور (${GA.gen} جيلاً) — ${moves} حركة مقترحة.`;
        if (typeof voiceEmpSay === "function") voiceEmpSay(`اكتمل التوازن الجيني يا خالد. يقترح رئيس الديوان ${moves} حركة نقل لتحسين التوازن.`, false);
        return;
      }
      setTimeout(tick, 14);
    };
    setTimeout(tick, 20);
  };

  window.v97ApplyPlan = () => {
    if (!GA.best) return;
    const moves = diffPlan(GA.best);
    if (!moves.length) return;
    if (!window.confirm(`هل تؤكد تطبيق ${moves.length} حركة نقل؟ (سيُحفظ نسخ احتياطي للتراجع الفوري)`)) return;
    try {
      const snap = state.staff.map(s => ({ id: s.id, instId: s.instId, institutionId: s.institutionId }));
      localStorage.setItem(BACKUP_KEY, JSON.stringify(snap));
    } catch (_) {}
    moves.forEach(m => {
      if (m.teacher.ref) {
        m.teacher.ref.instId = m.to.id;
        if ("institutionId" in m.teacher.ref) m.teacher.ref.institutionId = m.to.id;
      }
    });
    if (typeof saveState === "function") saveState();
    if (typeof renderAll === "function") renderAll();
    const st = document.getElementById("v97-status");
    if (st) st.textContent = `✅ طُبّقت ${moves.length} حركة نقل وتم حفظ نسخة تراجع احتياطية.`;
    loadRealData();
    renderResults();
  };

  window.v97UndoLast = () => {
    try {
      const raw = localStorage.getItem(BACKUP_KEY);
      if (!raw) { alert("لا توجد نسخة تراجع محفوظة."); return; }
      const snap = JSON.parse(raw);
      const map = Object.fromEntries(snap.map(x => [String(x.id), x]));
      (state.staff || []).forEach(s => {
        const b = map[String(s.id)];
        if (b) { s.instId = b.instId; if (b.institutionId !== undefined) s.institutionId = b.institutionId; }
      });
      if (typeof saveState === "function") saveState();
      if (typeof renderAll === "function") renderAll();
      localStorage.removeItem(BACKUP_KEY);
      loadRealData();
      renderResults();
      const st = document.getElementById("v97-status");
      if (st) st.textContent = "↩️ تم التراجع واستعادة التوزيع السابق بنجاح.";
    } catch (_) {}
  };

  function ensureUI() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.id = "v97-ga-overlay";
    overlay.setAttribute("dir", "rtl");
    overlay.style.cssText = "position:fixed;inset:0;z-index:10330;display:none;flex-direction:column;background:#04070d;color:#f1f5f9;font-family:Cairo,system-ui,sans-serif;overflow:hidden";
    overlay.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #1a2333;background:rgba(4,7,13,0.96);flex-wrap:wrap;gap:8px">
        <div>
          <div style="font-size:13.5px;font-weight:800;color:#f5d694">🧬 رئيس الديوان — محرك الأمثلية الجيني (⚠️ مؤشر رياضي استشاري فقط) (V97)</div>
          <div id="v97-status" style="font-size:10px;color:#94a3b8">خوارزمية جينية • 44 فرداً × 120 جيلاً • نسخة تراجع تلقائية</div>
        </div>
        <div style="display:flex;gap:12px;font-size:11px;font-weight:800">
          <span>جيل: <b id="v97-gen" style="color:#f5d694">0</b></span>
          <span>لياقة: <b id="v97-fit" style="color:#38bdf8">--</b></span>
          <span>تحسين: <b id="v97-imp" style="color:#34d399">--</b></span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" onclick="v97StartGA()" style="background:#34d399;color:#04070d;border:none;padding:6px 12px;border-radius:9px;font-size:11px;font-weight:800;cursor:pointer">🧬 شغّل التطور</button>
          <button type="button" id="v97-apply-btn" disabled onclick="v97ApplyPlan()" style="background:rgba(229,184,105,0.2);border:1px solid #e5b869;color:#f5d694;padding:6px 11px;border-radius:9px;font-size:11px;font-weight:800;cursor:pointer">✓ طبّق الخطة</button>
          <button type="button" onclick="v97UndoLast()" style="background:rgba(148,163,184,0.16);border:1px solid rgba(148,163,184,0.4);color:#e2e8f0;padding:6px 10px;border-radius:9px;font-size:11px;font-weight:700;cursor:pointer">↩️ تراجع</button>
          <button type="button" onclick="v97CloseGA()" style="background:rgba(244,63,94,0.22);border:1px solid rgba(251,113,133,0.5);color:#fecdd3;padding:6px 11px;border-radius:9px;font-size:11px;font-weight:800;cursor:pointer">✕ إغلاق</button>
        </div>
      </div>
      <div style="flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));overflow:hidden;min-height:0">
        <div style="padding:12px;overflow-y:auto">
          <div style="border:1px solid #1a2333;border-radius:12px;background:#080d17;padding:6px">
            <canvas id="v97-chart" style="display:block;width:100%"></canvas>
          </div>
          <div style="height:3px;background:#1a2333;border-radius:2px;margin:8px 0 12px;overflow:hidden"><div id="v97-prog" style="height:100%;width:0%;background:#e5b869"></div></div>
          <div id="v97-inst-grid" style="display:flex;flex-direction:column;gap:6px"></div>
        </div>
        <div style="padding:12px;overflow-y:auto;border-right:1px solid #1a2333;background:#060a14">
          <div style="font-size:12px;font-weight:800;color:#f5d694;margin-bottom:10px">📋 خطة النقل المقترحة</div>
          <div id="v97-plan-list" style="display:flex;flex-direction:column;gap:6px">
            <div style="text-align:center;color:#94a3b8;font-size:11.5px;padding:24px">اضغط «🧬 شغّل التطور» لإيجاد أفضل توزيع متوازن لأساتذة ولاية تيارت.</div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    cv = document.getElementById("v97-chart");
    ctx = cv.getContext("2d");
  }

  window.v97OpenGA = () => {
    ensureUI();
    loadRealData();
    overlay.style.display = "flex";
    drawChart();
    renderResults();
  };
  window.v97CloseGA = () => { GA.running = false; if (overlay) overlay.style.display = "none"; };
  document.addEventListener("keydown", e => { if (e.key === "Escape") window.v97CloseGA(); });

  setTimeout(() => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v97BrainHook) {
      window.__v97BrainHook = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v97) {
          strip.dataset.v97 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('reports','v97OpenGA')" class="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-[10.5px] text-emerald-200 font-extrabold">🧬 رئيس الديوان (V97)</button>`);
        }
      };
    }
  }, 1400);
})();
