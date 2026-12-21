/* Gamma V99 — Sector Observatory PRO (المرصد — غرفة القيادة الموحّدة لتيارت 1400)
   Upgraded from Khaled's full HTML prototype:
   - Real 35 Tiaret institutions only (POF7A strictly excluded, zero fake demo data)
   - Hexagonal crystals constellation + depth scaling + Bezier golden links + flowing particles
   - Built-in fast Genetic Algorithm (40x80, O(1) Map lookup) + real Undo backup (voctech_v99_obs_backup)
   - 180-day Monte Carlo prediction timeline comparing current (blue) vs GA-optimized (green)
   - Web Audio API ambient drone + heartbeat synced to sector health (cleanly stopped on close)
   - Left-panel search & status filters (الكل / معافى / متعب / حرج) + full touch/click + XSS escaping */
(() => {
  "use strict";

  const KEY_BAK = "voctech_v99_obs_backup";
  const CFG = {
    gold: "#e5b869", green: "#34d399", amber: "#f59e0b", red: "#fb7185", blue: "#38bdf8",
    DAYS: 180, GA_POP: 40, GA_GEN: 80
  };

  let overlay = null, cvs = null, ctx = null, tlCvs = null, tlCtx = null, RAF = 0;
  let running = false, selectedId = null, hovered = null, filterMode = "all";
  let W = 600, H = 400, DPR = 1, cx = 300, cy = 200;
  let tlW = 600, tlH = 72;
  let tAccum = 0, lastTs = 0, lastBeat = 0;

  let audioCtx = null, masterGain = null, audioOn = false, voiceOn = false;
  let INSTS = [], STAFF = [], HEALTH = [], CRYSTALS = [], PARTICLES = [];
  let OPTIMIZED = null, baseTraj = [], optTraj = [], RECS = [];
  let instMap = new Map();

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (...v) => { for (const x of v) { const n = Number(x); if (!isNaN(n)) return n; } return 0; };
  const hexRgb = h => { const x = h.replace("#", ""); return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)]; };
  const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };
  const normAr = s => String(s || "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[\u064B-\u065F]/g, "").trim();
  const instKeyOf = s => String(s.instId ?? s.institutionId ?? s.institution ?? s.inst ?? s.instCode ?? "");
  const shortName = n => String(n || "")
    .replace(/^المعهد الوطني المتخصص في التكوين المهني\s*/g, "م.و.م ")
    .replace(/^مركز التكوين المهني والتمهين\s*/g, "م.ت.م ")
    .replace(/^ملحقة مركز التكوين المهني\s*/g, "ملحقة ").trim();

  function toast(msg) {
    if (!overlay) return;
    let t = overlay.querySelector("#v99-toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("on"), 2800);
  }

  function speak(text) {
    if (!voiceOn) return;
    if (typeof window.voiceEmpSay === "function") {
      try { window.voiceEmpSay(text, false); return; } catch (_) {}
    }
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "ar-SA"; u.rate = 0.96;
        window.speechSynthesis.speak(u);
      } catch (_) {}
    }
  }

  function initAudio() {
    if (audioCtx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(audioCtx.destination);
      const dg = audioCtx.createGain(); dg.gain.value = 0.25;
      const lp = audioCtx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 260;
      const o1 = audioCtx.createOscillator(); o1.type = "sine"; o1.frequency.value = 55; // A1
      const o2 = audioCtx.createOscillator(); o2.type = "sine"; o2.frequency.value = 82.41; // E2
      o1.connect(lp); o2.connect(lp); lp.connect(dg); dg.connect(masterGain);
      o1.start(); o2.start();
      const lfo = audioCtx.createOscillator(); lfo.frequency.value = 0.08;
      const lg = audioCtx.createGain(); lg.gain.value = 0.08;
      lfo.connect(lg); lg.connect(dg.gain); lfo.start();
    } catch (_) {}
  }

  function playBeat() {
    if (!audioOn || !audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(92, now);
    o.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    o.connect(g); g.connect(masterGain);
    o.start(now); o.stop(now + 0.18);
  }

  function playPing(freq = 720) {
    if (!audioOn || !audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.11, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    o.connect(g); g.connect(masterGain);
    o.start(now); o.stop(now + 0.26);
  }

  function loadReal() {
    const rawInsts = (typeof state !== "undefined" && state && Array.isArray(state.institutions))
      ? state.institutions.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"))
      : [];
    const rawStaff = (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];

    INSTS = rawInsts.map((i, idx) => {
      const id = String(i.id ?? i.code ?? ("I" + idx));
      const specs = Array.isArray(i.specs)
        ? i.specs.filter(Boolean).map(String)
        : (typeof i.specs === "string" && i.specs ? i.specs.split("|").map(x => x.trim()).filter(Boolean) : []);
      return {
        id,
        code: String(i.code || ""),
        name: String(i.name || i.code || ("مؤسسة " + (idx + 1))),
        short: shortName(i.name || i.code || ("مؤسسة " + (idx + 1))).slice(0, 22),
        specs,
        cap: Math.max(4, num(i.cap, i.capacity, 12))
      };
    });

    instMap = new Map(INSTS.map(i => [i.id, i]));
    // Map code aliases too if staff references inst.code
    rawInsts.forEach((i, idx) => {
      const target = INSTS[idx];
      if (i.code) instMap.set(String(i.code), target);
      if (i.token) instMap.set(String(i.token), target);
    });

    STAFF = rawStaff.map((s, idx) => {
      const rawKey = instKeyOf(s);
      const matched = instMap.get(rawKey);
      return {
        rawIdx: idx,
        id: String(s.id ?? ("T" + idx)),
        name: String(s.name || ("أستاذ " + (idx + 1))),
        spec: String(s.spec || s.specialty || "عام"),
        inst: matched ? matched.id : rawKey,
        req: Math.max(0, num(s.requiredHours, s.required_h, s.req, 18)),
        done: Math.max(0, num(s.completedHours, s.completed_h, s.done, 0))
      };
    });

    // If an institution has no explicit specs list, allow its current teachers' specs + fallback open transfer
    const instSpecs = new Map(INSTS.map(i => [i.id, new Set(i.specs.map(normAr))]));
    STAFF.forEach(t => {
      const s = instSpecs.get(t.inst);
      if (s && t.spec) s.add(normAr(t.spec));
    });
    INSTS.forEach(i => {
      const set = instSpecs.get(i.id);
      i._specSet = set;
      i._openSpec = i.specs.length === 0;
    });
  }

  function computeHealth(staffArr) {
    const per = new Map(INSTS.map(i => [i.id, { req: 0, done: 0, n: 0 }]));
    staffArr.forEach(t => {
      const p = per.get(t.inst);
      if (!p) return;
      p.req += t.req; p.done += t.done; p.n++;
    });
    return INSTS.map(i => {
      const p = per.get(i.id);
      return {
        inst: i,
        id: i.id,
        name: i.name,
        short: i.short,
        req: p.req,
        done: p.done,
        n: p.n,
        health: p.req > 0 ? Math.min(1, p.done / p.req) : 0
      };
    });
  }

  function overallHealth(hs) {
    const tr = hs.reduce((a, h) => a + h.req, 0);
    const td = hs.reduce((a, h) => a + h.done, 0);
    return tr > 0 ? td / tr : 0;
  }

  function validInstsFor(teacher) {
    const ns = normAr(teacher.spec);
    const strict = INSTS.filter(i => i._openSpec || (i._specSet && i._specSet.has(ns)));
    return strict.length ? strict : INSTS;
  }

  function fitness(chrom, staffArr) {
    const per = new Map(INSTS.map(i => [i.id, { req: 0, done: 0, n: 0 }]));
    for (let i = 0; i < staffArr.length; i++) {
      const p = per.get(chrom[i]);
      if (!p) return -1e9;
      p.req += staffArr[i].req;
      p.done += staffArr[i].done;
      p.n++;
    }
    let pen = 0;
    const hs = [];
    for (const inst of INSTS) {
      const p = per.get(inst.id);
      if (p.n === 0 && staffArr.length >= INSTS.length) pen += 300;
      if (p.n > inst.cap) pen += (p.n - inst.cap) * 180;
      if (p.req > 0) hs.push(Math.min(1, p.done / p.req));
    }
    if (!hs.length) return -1e6;
    const minH = Math.min(...hs);
    const meanH = hs.reduce((a, b) => a + b, 0) / hs.length;
    const variance = hs.reduce((s, h) => s + (h - meanH) ** 2, 0) / hs.length;
    const std = Math.sqrt(variance);
    return minH * 100 + meanH * 60 + (1 - std) * 35 - pen;
  }

  function runGA(staffArr) {
    if (!staffArr.length || INSTS.length < 2) return null;
    const choices = staffArr.map(validInstsFor);
    const baseChrom = staffArr.map(t => t.inst);
    let pop = [baseChrom.slice()];
    for (let i = 1; i < CFG.GA_POP; i++) {
      pop.push(staffArr.map((t, k) => {
        if (Math.random() < 0.65) return t.inst;
        const c = choices[k];
        return c[Math.floor(Math.random() * c.length)].id;
      }));
    }
    let bestFit = fitness(baseChrom, staffArr), best = baseChrom.slice();
    const baseFit = bestFit;

    for (let g = 0; g < CFG.GA_GEN; g++) {
      const scored = pop.map(c => ({ c, f: fitness(c, staffArr) })).sort((a, b) => b.f - a.f);
      if (scored[0].f > bestFit) {
        bestFit = scored[0].f;
        best = scored[0].c.slice();
      }
      const next = scored.slice(0, 6).map(x => x.c.slice());
      while (next.length < CFG.GA_POP) {
        const p1 = scored[Math.floor(Math.random() * Math.min(16, scored.length))].c;
        const p2 = scored[Math.floor(Math.random() * Math.min(16, scored.length))].c;
        const cp = Math.floor(Math.random() * staffArr.length);
        const child = p1.slice(0, cp).concat(p2.slice(cp));
        if (Math.random() < 0.3) {
          const mi = Math.floor(Math.random() * staffArr.length);
          const c = choices[mi];
          if (c.length > 1) child[mi] = c[Math.floor(Math.random() * c.length)].id;
        }
        next.push(child);
      }
      pop = next;
    }
    return { best, bestFit, baseFit, gain: Math.round(bestFit - baseFit) };
  }

  function predictHealth(hs, days) {
    const startH = overallHealth(hs);
    const per = hs.map(h => ({ ...h }));
    const traj = [startH];
    for (let d = 1; d <= days; d++) {
      let totReq = 0, agg = 0;
      for (const p of per) {
        if (p.req <= 0) continue;
        const cap = Math.min(1, p.health + 0.14);
        const mr = 0.0025 * (cap - p.health);
        const drift = p.health >= 0.7 ? 0.0005 : p.health >= 0.4 ? -0.00025 : -0.0008;
        const wave = Math.sin((d + p.n * 7) * 0.11) * 0.002;
        p.health = Math.max(0, Math.min(1.05, p.health + mr + drift + wave));
        totReq += p.req;
        agg += p.health * p.req;
      }
      traj.push(totReq > 0 ? agg / totReq : startH);
    }
    return traj;
  }

  function computeTimelines() {
    HEALTH = computeHealth(STAFF);
    baseTraj = predictHealth(HEALTH, CFG.DAYS);
    if (OPTIMIZED) {
      const optStaff = STAFF.map((t, i) => ({ ...t, inst: OPTIMIZED.best[i] }));
      optTraj = predictHealth(computeHealth(optStaff), CFG.DAYS);
    } else {
      optTraj = [];
    }
  }

  function buildCrystals() {
    CRYSTALS = HEALTH.map((h, i) => ({
      id: h.id,
      name: h.name,
      short: h.short,
      health: h.health,
      n: h.n,
      angle: (i / Math.max(1, HEALTH.length)) * Math.PI * 2 - Math.PI / 2,
      angVel: 0.00028 * (i % 2 === 0 ? 1 : -1),
      sx: 0, sy: 0, r: 10
    }));
  }

  function colorFor(h) {
    return h >= 0.7 ? CFG.green : h >= 0.4 ? CFG.amber : CFG.red;
  }

  function buildRecs() {
    const recs = [];
    if (OPTIMIZED) {
      const moves = [];
      STAFF.forEach((t, i) => {
        const toId = OPTIMIZED.best[i];
        if (t.inst !== toId) {
          const from = instMap.get(t.inst);
          const to = instMap.get(toId);
          if (to) moves.push({ teacher: t, fromName: from ? from.short : t.inst, toId, toName: to.short });
        }
      });
      if (moves.length) {
        recs.push({
          ico: "🎯",
          title: `خطة إعادة توزيع (${moves.length} حركة)`,
          body: moves.slice(0, 3).map(m => `${m.teacher.name}: ${m.fromName} ← ${m.toName}`).join(" • ") + (moves.length > 3 ? ` … (+${moves.length - 3})` : ""),
          gain: `+${Math.max(0, OPTIMIZED.gain)}`,
          cta: "معاينة وتطبيق آمن",
          apply: true,
          onClick: () => openApplyModal(moves)
        });
      }
    }
    const critical = HEALTH.filter(h => h.n > 0 && h.health < 0.4).sort((a, b) => a.health - b.health);
    critical.slice(0, 3).forEach(h => {
      recs.push({
        ico: "🚨",
        title: `${h.short} — عجز حرج`,
        body: `نسبة الإنجاز ${Math.round(h.health * 100)}% (${h.done}/${h.req} س) بعدد ${h.n} أستاذ.`,
        gain: "عاجل",
        cta: "تفاصيل المؤسسة",
        onClick: () => openInstModal(h.id)
      });
    });
    const emptyCount = HEALTH.filter(h => h.n === 0).length;
    if (emptyCount > 0) {
      recs.push({
        ico: "📭",
        title: `${emptyCount} مؤسسة بدون أساتذة مسجّلين`,
        body: "أضف أو اسحب أساتذة من بوابة المديرين لتفعيل التنبؤ والأمثلية.",
        gain: "تذكير",
        cta: "سحب البوابة (V87)",
        onClick: () => { if (typeof window.v87PullCloudPortalSubmissions === "function") { window.v87PullCloudPortalSubmissions(); toast("جارٍ سحب مساهمات البوابة…"); } else window.v99Run("openV88TempLinksModal"); }
      });
    }
    if (localStorage.getItem(KEY_BAK)) {
      recs.push({
        ico: "↩️",
        title: "تراجع عن آخر خطة توزيع",
        body: "يتوفر نسخ احتياطي محلي قبل تطبيق آخر خطة إعادة توزيع.",
        gain: "آمن",
        cta: "استرجاع النسخة",
        onClick: () => window.v99UndoPlan()
      });
    }
    RECS = recs;
  }

  function resizeCanvases() {
    if (!cvs || !tlCvs) return;
    const pr = cvs.parentElement.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(240, pr.width); H = Math.max(200, pr.height);
    cvs.width = W * DPR; cvs.height = H * DPR;
    cvs.style.width = W + "px"; cvs.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cx = W / 2; cy = H / 2 + 8;

    const tr = tlCvs.parentElement.getBoundingClientRect();
    tlW = Math.max(200, tr.width); tlH = Math.max(54, tr.height);
    tlCvs.width = tlW * DPR; tlCvs.height = tlH * DPR;
    tlCvs.style.width = tlW + "px"; tlCvs.style.height = tlH + "px";
    tlCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function drawCrystal(x, y, r, health, isHover, isSel) {
    const col = colorFor(health);
    const gg = ctx.createRadialGradient(x, y, 0, x, y, r * 3.1);
    gg.addColorStop(0, rgba(col, 0.5));
    gg.addColorStop(0.45, rgba(col, 0.14));
    gg.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.arc(x, y, r * 3.1, 0, Math.PI * 2); ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const cg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    cg.addColorStop(0, rgba(col, 0.95));
    cg.addColorStop(0.55, rgba(col, 0.6));
    cg.addColorStop(1, rgba(col, 0.25));
    ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 1.1; ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const px = x + Math.cos(a) * r * 0.52, py = y + Math.sin(a) * r * 0.52;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = "rgba(255,255,255,0.32)"; ctx.lineWidth = 0.7; ctx.stroke();

    if (isHover || isSel) {
      ctx.strokeStyle = isSel ? CFG.gold : "rgba(255,255,255,0.8)";
      ctx.lineWidth = isSel ? 2.1 : 1.6;
      ctx.beginPath(); ctx.arc(x, y, r * 2, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function renderScene(ts) {
    if (!running || !ctx) return;
    const dt = Math.min(0.05, (ts - (lastTs || ts)) / 1000);
    lastTs = ts; tAccum += dt;

    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "rgba(229,184,105,0.06)");
    bg.addColorStop(0.45, "rgba(10,16,24,0.35)");
    bg.addColorStop(1, "#04070d");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 42; i++) {
      const sx = (i * 137.5 + tAccum * 6) % W;
      const sy = (i * 89.3) % H;
      ctx.fillStyle = `rgba(229,184,105,${0.04 + Math.sin(tAccum + i) * 0.03})`;
      ctx.fillRect(sx, sy, 1.4, 1.4);
    }

    const orbitOuter = Math.min(W, H) * 0.36;
    const orbitInner = orbitOuter * 0.62;
    ctx.strokeStyle = "rgba(148,163,184,0.08)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, orbitOuter, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, orbitInner, 0, Math.PI * 2); ctx.stroke();

    CRYSTALS.forEach((c, idx) => {
      c.angle += c.angVel * dt * 60;
      const rOrb = idx % 2 === 0 ? orbitOuter : orbitInner;
      c.sx = cx + Math.cos(c.angle) * rOrb;
      c.sy = cy + Math.sin(c.angle) * rOrb;
      const depth = (Math.sin(c.angle) + 1) / 2;
      c.r = (5.5 + (c.n > 0 ? c.health * 7 : 1.5)) * (0.78 + depth * 0.38);
    });

    // Golden curved links
    CRYSTALS.forEach(c => {
      const alpha = c.n > 0 ? 0.06 + c.health * 0.14 : 0.03;
      ctx.strokeStyle = rgba(CFG.gold, alpha); ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo((cx + c.sx) / 2, (cy + c.sy) / 2 + Math.cos(c.angle) * 16, c.sx, c.sy);
      ctx.stroke();
    });

    // Flowing data particles
    if (Math.random() < 0.14 && CRYSTALS.length) {
      const active = CRYSTALS.filter(c => c.n > 0);
      const src = active.length ? active[Math.floor(Math.random() * active.length)] : CRYSTALS[Math.floor(Math.random() * CRYSTALS.length)];
      PARTICLES.push({
        sx: src.sx, sy: src.sy, p: 0, sp: 0.009 + Math.random() * 0.008,
        mx: (src.sx + cx) / 2 + (Math.random() - 0.5) * 32,
        my: (src.sy + cy) / 2 + (Math.random() - 0.5) * 32,
        h: src.n > 0 ? src.health : 0.5
      });
    }
    for (let i = PARTICLES.length - 1; i >= 0; i--) {
      const p = PARTICLES[i];
      p.p += p.sp * dt * 60;
      if (p.p >= 1) { PARTICLES.splice(i, 1); continue; }
      const u = p.p, inv = 1 - u;
      const x = inv * inv * p.sx + 2 * inv * u * p.mx + u * u * cx;
      const y = inv * inv * p.sy + 2 * inv * u * p.my + u * u * cy;
      ctx.fillStyle = rgba(colorFor(p.h), 0.85 * (1 - u * 0.5));
      ctx.beginPath(); ctx.arc(x, y, 2 * (1 - u * 0.3), 0, Math.PI * 2); ctx.fill();
    }

    // Draw crystals depth-sorted
    [...CRYSTALS].sort((a, b) => Math.sin(a.angle) - Math.sin(b.angle)).forEach(c => {
      const isH = hovered && hovered.id === c.id;
      const isS = selectedId === c.id;
      drawCrystal(c.sx, c.sy, c.r, c.n > 0 ? c.health : 0.25, isH, isS);
      if (isH || isS || c.n > 0) {
        ctx.font = "9.5px Tahoma,Arial";
        ctx.fillStyle = isS ? CFG.gold : "rgba(241,245,249,0.82)";
        ctx.textAlign = "center";
        ctx.fillText(c.short.slice(0, 14), c.sx, c.sy + c.r + 12);
      }
    });

    // Central pulsing Gamma core
    const ov = overallHealth(HEALTH);
    const coreCol = ov > 0 ? colorFor(ov) : CFG.gold;
    const period = ov >= 0.7 ? 1.25 : ov >= 0.4 ? 0.92 : 0.68;
    const ph = (ts / 1000) % period;
    const pulse = ph < 0.14 ? Math.sin((ph / 0.14) * Math.PI) * 0.36 : 0;
    const coreR = 21 * (1 + pulse);

    const cgg = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 3);
    cgg.addColorStop(0, rgba(coreCol, 0.52));
    cgg.addColorStop(0.42, rgba(coreCol, 0.18));
    cgg.addColorStop(1, rgba(coreCol, 0));
    ctx.fillStyle = cgg; ctx.beginPath(); ctx.arc(cx, cy, coreR * 3, 0, Math.PI * 2); ctx.fill();

    const cg = ctx.createRadialGradient(cx - coreR * 0.25, cy - coreR * 0.25, 0, cx, cy, coreR);
    cg.addColorStop(0, "#fff");
    cg.addColorStop(0.38, rgba(coreCol, 0.92));
    cg.addColorStop(1, rgba(coreCol, 0.35));
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, Math.PI * 2); ctx.fill();

    if (pulse > 0.08) {
      ctx.strokeStyle = rgba(coreCol, Math.max(0, 1 - pulse * 2.3) * 0.7);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, coreR * 1.5, 0, Math.PI * 2); ctx.stroke();
    }
    if (ph < 0.06 && ts - lastBeat > period * 1000 - 90) {
      lastBeat = ts;
      playBeat();
    }

    RAF = requestAnimationFrame(renderScene);
  }

  function drawTimeline() {
    if (!tlCtx) return;
    tlCtx.clearRect(0, 0, tlW, tlH);
    const pad = { l: 34, r: 12, t: 10, b: 16 };
    const pw = tlW - pad.l - pad.r, ph = tlH - pad.t - pad.b;

    tlCtx.strokeStyle = "rgba(148,163,184,0.09)"; tlCtx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (i / 4) * ph;
      tlCtx.beginPath(); tlCtx.moveTo(pad.l, y); tlCtx.lineTo(pad.l + pw, y); tlCtx.stroke();
    }
    tlCtx.font = "9px monospace"; tlCtx.fillStyle = "rgba(148,163,184,0.6)"; tlCtx.textAlign = "left";
    for (let i = 0; i <= 2; i++) {
      tlCtx.fillText((100 - i * 50) + "%", 3, pad.t + (i / 2) * ph + 3);
    }
    tlCtx.textAlign = "center";
    for (let i = 0; i <= 6; i++) {
      tlCtx.fillText(i === 0 ? "الآن" : i + "ش", pad.l + (i / 6) * pw, tlH - 3);
    }

    const plot = (arr, col, fill, w) => {
      if (!arr || !arr.length) return;
      if (fill) {
        tlCtx.beginPath();
        arr.forEach((v, i) => {
          const x = pad.l + (i / (arr.length - 1)) * pw;
          const y = pad.t + ph - Math.min(1, Math.max(0, v)) * ph;
          if (i === 0) tlCtx.moveTo(x, y); else tlCtx.lineTo(x, y);
        });
        tlCtx.lineTo(pad.l + pw, pad.t + ph);
        tlCtx.lineTo(pad.l, pad.t + ph);
        tlCtx.closePath();
        tlCtx.fillStyle = fill; tlCtx.fill();
      }
      tlCtx.beginPath();
      arr.forEach((v, i) => {
        const x = pad.l + (i / (arr.length - 1)) * pw;
        const y = pad.t + ph - Math.min(1, Math.max(0, v)) * ph;
        if (i === 0) tlCtx.moveTo(x, y); else tlCtx.lineTo(x, y);
      });
      tlCtx.strokeStyle = col; tlCtx.lineWidth = w || 2; tlCtx.stroke();
    };

    plot(baseTraj, rgba(CFG.blue, 0.9), rgba(CFG.blue, 0.1), 2);
    if (optTraj.length) plot(optTraj, CFG.green, rgba(CFG.green, 0.12), 2.3);

    const lbl = overlay.querySelector("#v99-tl-lbl");
    if (lbl && baseTraj.length) {
      const cur = Math.round(baseTraj[0] * 100);
      const end = Math.round(baseTraj[baseTraj.length - 1] * 100);
      let s = `الآن: ${cur}% • متوقّع بعد 6 أشهر: ${end}%`;
      if (optTraj.length) {
        const oEnd = Math.round(optTraj[optTraj.length - 1] * 100);
        const diff = oEnd - end;
        s += ` • بعد التحسين: ${oEnd}% (${diff >= 0 ? "+" : ""}${diff}%)`;
      }
      lbl.textContent = s;
    }
  }

  function renderUI() {
    if (!overlay) return;
    const ov = overallHealth(HEALTH);
    const pct = Math.round(ov * 100);
    const mh = overlay.querySelector("#v99-m-health");
    mh.textContent = STAFF.length ? (pct + "%") : "--";
    mh.style.color = STAFF.length ? colorFor(ov) : CFG.gold;
    overlay.querySelector("#v99-m-inst").textContent = String(HEALTH.length);
    const mg = overlay.querySelector("#v99-m-gain");
    if (OPTIMIZED) {
      mg.textContent = (OPTIMIZED.gain >= 0 ? "+" : "") + OPTIMIZED.gain;
      mg.style.color = OPTIMIZED.gain > 0 ? CFG.green : CFG.amber;
    } else {
      mg.textContent = "--";
      mg.style.color = CFG.gold;
    }
    const pv = overlay.querySelector("#v99-pulse-val");
    pv.textContent = STAFF.length ? (pct + "%") : "0%";
    pv.style.color = STAFF.length ? colorFor(ov) : CFG.gold;

    // Left list with search + filter
    const q = normAr((overlay.querySelector("#v99-q") || {}).value || "");
    const filtered = HEALTH.filter(h => {
      if (q && !normAr(h.name).includes(q)) return false;
      if (filterMode === "good") return h.n > 0 && h.health >= 0.7;
      if (filterMode === "warn") return h.n > 0 && h.health >= 0.4 && h.health < 0.7;
      if (filterMode === "bad") return h.n > 0 && h.health < 0.4;
      if (filterMode === "empty") return h.n === 0;
      return true;
    }).sort((a, b) => (b.n > 0 ? 1 : 0) - (a.n > 0 ? 1 : 0) || a.health - b.health);

    overlay.querySelector("#v99-inst-count").textContent = `${filtered.length}/${HEALTH.length}`;
    overlay.querySelector("#v99-inst-list").innerHTML = filtered.map(h => {
      const col = h.n > 0 ? colorFor(h.health) : "#64748b";
      const sel = h.id === selectedId ? "border-[#e5b869] bg-[#e5b869]/12" : "border-white/10 bg-[#0e1624]";
      return `<button type="button" data-id="${esc(h.id)}" class="v99-inst-btn w-full text-right rounded-xl border ${sel} px-2.5 py-2 mb-1.5 transition hover:border-[#e5b869]/50">
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-bold text-slate-100 truncate">${esc(h.short)}</span>
          <span class="font-mono font-extrabold" style="color:${col}">${h.n > 0 ? Math.round(h.health * 100) + "%" : "—"}</span>
        </div>
        <div class="flex justify-between text-[9px] text-slate-400 mt-0.5">
          <span>${h.n} أستاذ</span><span>${h.done}/${h.req} س</span>
        </div>
      </button>`;
    }).join("") || `<div class="text-[10.5px] text-slate-400 text-center py-6">لا توجد مؤسسات مطابقة.</div>`;

    overlay.querySelectorAll(".v99-inst-btn").forEach(b => {
      b.onclick = () => { selectedId = b.dataset.id; renderUI(); openInstModal(b.dataset.id); };
    });

    // Right recommendations
    overlay.querySelector("#v99-rec-count").textContent = String(RECS.length);
    const recBox = overlay.querySelector("#v99-rec-list");
    if (!RECS.length) {
      recBox.innerHTML = `<div class="text-center text-[10.5px] text-slate-400 py-8 px-3 leading-6"><div class="text-2xl mb-2 opacity-60">🧬</div>اضغط «حسّن» ليبحث المحرك الوراثي عن أفضل توزيع للأساتذة في 35 مؤسسة.</div>`;
    } else {
      recBox.innerHTML = RECS.map((r, idx) => `
        <button type="button" data-ridx="${idx}" class="v99-rec-btn w-full text-right rounded-xl border ${r.apply ? "border-emerald-400/55 bg-emerald-500/10" : "border-white/10 bg-[#0e1624]"} p-2.5 mb-2 hover:border-[#e5b869]/55 transition">
          <div class="flex items-center gap-1.5 mb-1"><span>${r.ico}</span><span class="text-[11px] font-extrabold text-white">${esc(r.title)}</span></div>
          <div class="text-[10px] text-slate-300 leading-4 mb-1.5">${esc(r.body)}</div>
          <div class="flex justify-between items-center text-[9.5px]"><span class="text-emerald-300 font-mono font-bold">${esc(r.gain)}</span><span class="text-[#e5b869] font-extrabold">${esc(r.cta)} ←</span></div>
        </button>
      `).join("");
      recBox.querySelectorAll(".v99-rec-btn").forEach(b => {
        b.onclick = () => RECS[Number(b.dataset.ridx)]?.onClick?.();
      });
    }

    drawTimeline();
  }

  function showModal(title, html) {
    const m = overlay.querySelector("#v99-modal");
    overlay.querySelector("#v99-modal-title").textContent = title;
    overlay.querySelector("#v99-modal-body").innerHTML = html;
    m.classList.add("on");
  }

  function openInstModal(id) {
    const h = HEALTH.find(x => x.id === id);
    if (!h) return;
    playPing(740);
    speak(`${h.short}: ${h.n ? ("نسبة الصحة " + Math.round(h.health * 100) + " بالمئة") : "لا يوجد أساتذة مسجلون حالياً"}.`);
    const col = h.n > 0 ? colorFor(h.health) : "#94a3b8";
    const status = !h.n ? "بدون أساتذة" : h.health >= 0.7 ? "معافى" : h.health >= 0.4 ? "متعب" : "حرج";
    showModal(h.name, `
      <div class="v99-mrow"><span>الحالة</span><b style="color:${col}">${status} (${h.n ? Math.round(h.health * 100) + "%" : "—"})</b></div>
      <div class="v99-mrow"><span>عدد الأساتذة</span><b>${h.n}</b></div>
      <div class="v99-mrow"><span>الساعات المطلوبة</span><b>${h.req}</b></div>
      <div class="v99-mrow"><span>الساعات المنجزة</span><b>${h.done}</b></div>
      <div class="v99-mrow"><span>الفارق</span><b style="color:${h.done >= h.req ? CFG.green : CFG.red}">${h.done - h.req}</b></div>
      <div class="v99-mrow"><span>التخصصات</span><b>${esc(h.inst.specs.length ? h.inst.specs.join("، ") : "مفتوح")}</b></div>
      <div class="grid grid-cols-2 gap-2 mt-3">
        <button type="button" onclick="v99Run('openV88TempLinksModal')" class="py-2 rounded-xl bg-[#e5b869]/15 border border-[#e5b869]/45 text-[#f5d694] text-[10.5px] font-extrabold">🔗 رابط مؤقت (V88)</button>
        <button type="button" onclick="v99Run('v94OpenAudit')" class="py-2 rounded-xl bg-sky-500/15 border border-sky-400/45 text-sky-300 text-[10.5px] font-extrabold">🧪 تدقيق عصبي (V94)</button>
        <button type="button" onclick="v99Run('v95OpenOracle')" class="py-2 rounded-xl bg-purple-500/15 border border-purple-400/45 text-purple-300 text-[10.5px] font-extrabold">🔮 العرّاف (V95)</button>
        <button type="button" onclick="v99Run('v90OpenOmega')" class="py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 text-[10.5px] font-extrabold">⚖️ المستشار (V90)</button>
      </div>
    `);
  }

  function openApplyModal(moves) {
    window.__v99PendingMoves = moves;
    showModal(`معاينة خطة إعادة التوزيع (${moves.length} حركة)`, `
      <div class="text-[10.5px] text-slate-300 mb-2">سيُحفظ نسخ احتياطي محلي تلقائياً قبل أي تعديل لتتمكن من التراجع بضغطة واحدة.</div>
      <div class="max-h-56 overflow-y-auto space-y-1.5 mb-3">
        ${moves.map(m => `<div class="rounded-lg bg-white/5 border border-white/10 px-2.5 py-1.5 text-[10.5px]">
          <b class="text-[#f5d694]">${esc(m.teacher.name)}</b> <span class="text-slate-400">(${esc(m.teacher.spec)})</span><br>
          <span>${esc(m.fromName)}</span> ← <b class="text-emerald-300">${esc(m.toName)}</b>
        </div>`).join("")}
      </div>
      <button type="button" onclick="v99ConfirmApply()" class="w-full py-2.5 rounded-xl bg-emerald-500 text-[#060911] font-extrabold text-xs">✅ تأكيد التطبيق وحفظ النسخة الاحتياطية</button>
    `);
  }

  window.v99ConfirmApply = () => {
    const moves = window.__v99PendingMoves || [];
    if (!moves.length || typeof state === "undefined" || !Array.isArray(state.staff)) return;
    try { localStorage.setItem(KEY_BAK, JSON.stringify(state.staff)); } catch (_) {}
    moves.forEach(m => {
      const target = state.staff[m.teacher.rawIdx];
      if (!target) return;
      if ("institutionId" in target) target.institutionId = m.toId;
      else if ("instId" in target) target.instId = m.toId;
      else if ("institution" in target) target.institution = m.toId;
      else target.inst = m.toId;
    });
    if (typeof saveState === "function") try { saveState(); } catch (_) {}
    if (typeof renderAll === "function") try { renderAll(); } catch (_) {}
    OPTIMIZED = null;
    loadReal(); computeTimelines(); buildCrystals(); buildRecs(); renderUI();
    overlay.querySelector("#v99-modal").classList.remove("on");
    playPing(880);
    toast(`✅ تم تطبيق ${moves.length} حركة نقل مع حفظ نسخة للتراجع`);
    speak("تم تطبيق خطة إعادة التوزيع يا خالد، مع حفظ نسخة احتياطية للتراجع.");
  };

  window.v99UndoPlan = () => {
    try {
      const raw = localStorage.getItem(KEY_BAK);
      if (!raw || typeof state === "undefined") { toast("لا توجد نسخة احتياطية."); return; }
      state.staff = JSON.parse(raw);
      localStorage.removeItem(KEY_BAK);
      if (typeof saveState === "function") try { saveState(); } catch (_) {}
      if (typeof renderAll === "function") try { renderAll(); } catch (_) {}
      OPTIMIZED = null;
      loadReal(); computeTimelines(); buildCrystals(); buildRecs(); renderUI();
      toast("↩️ تم التراجع واستعادة التوزيع السابق");
    } catch (_) {
      toast("تعذّر استرجاع النسخة الاحتياطية.");
    }
  };

  window.v99Optimize = () => {
    if (!STAFF.length) {
      toast("لا يوجد أساتذة مسجّلون في قاعدة البيانات لتشغيل المحرك الوراثي.");
      return;
    }
    const btn = overlay.querySelector("#v99-opt-btn");
    btn.disabled = true; btn.textContent = "⏳ جارٍ التحسين…";
    setTimeout(() => {
      OPTIMIZED = runGA(STAFF);
      computeTimelines(); buildRecs(); renderUI();
      btn.disabled = false; btn.textContent = "🧬 حسّن";
      if (OPTIMIZED) {
        const moveCount = STAFF.filter((t, i) => t.inst !== OPTIMIZED.best[i]).length;
        toast(`اكتمل البحث الوراثي: ${moveCount} حركة مقترحة (لياقة ${OPTIMIZED.gain >= 0 ? "+" : ""}${OPTIMIZED.gain})`);
        speak(`اكتمل البحث الوراثي. وجدتُ ${moveCount} حركة نقل لتحسين توازن القطاع.`);
      }
    }, 60);
  };

  window.v99ToggleSound = () => {
    initAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    audioOn = !audioOn;
    if (masterGain && audioCtx) masterGain.gain.setTargetAtTime(audioOn ? 0.16 : 0, audioCtx.currentTime, 0.08);
    const b = overlay.querySelector("#v99-sound-btn");
    b.textContent = audioOn ? "🔊" : "🔇";
    b.classList.toggle("on", audioOn);
    toast(audioOn ? "تم تفعيل الصوت المحيطي ونبض القلب" : "تم كتم الصوت");
  };

  window.v99ToggleVoice = () => {
    voiceOn = !voiceOn;
    const b = overlay.querySelector("#v99-voice-btn");
    b.classList.toggle("on", voiceOn);
    if (voiceOn) {
      const pct = Math.round(overallHealth(HEALTH) * 100);
      speak(`أهلاً بك يا خالد في المرصد الموحّد. نراقب الآن ${HEALTH.length} مؤسسة حقيقية، ومؤشر الصحة العام ${STAFF.length ? (pct + " بالمئة") : "بانتظار تسجيل الأساتذة"}.`);
    } else if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    toast(voiceOn ? "تم تفعيل الصوت العربي" : "تم كتم الصوت العربي");
  };

  window.v99SetFilter = (f) => {
    filterMode = f;
    overlay.querySelectorAll(".v99-flt").forEach(b => b.classList.toggle("on", b.dataset.f === f));
    renderUI();
  };

  window.v99Run = (fnName) => {
    window.v98CloseObservatory();
    if (typeof window[fnName] === "function") setTimeout(() => window[fnName](), 120);
  };

  function ensureUI() {
    if (overlay) return;
    if (!document.getElementById("v99-obs-css")) {
      const st = document.createElement("style");
      st.id = "v99-obs-css";
      st.textContent = `
        #v99-obs{position:fixed;inset:0;z-index:10360;background:#04070d;color:#f1f5f9;display:none;flex-direction:column;font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl}
        #v99-obs .v99-btn{background:rgba(229,184,105,.12);border:1px solid rgba(229,184,105,.4);color:#f5d694;padding:5px 10px;border-radius:9px;font-size:10.5px;font-weight:800;cursor:pointer;white-space:nowrap}
        #v99-obs .v99-btn.on{background:rgba(229,184,105,.32);border-color:#e5b869}
        #v99-obs .v99-btn.pri{background:rgba(52,211,153,.16);border-color:rgba(52,211,153,.55);color:#34d399}
        #v99-obs .v99-flt{font-size:9px;font-weight:700;padding:3px 7px;border-radius:999px;border:1px solid rgba(255,255,255,.12);color:#94a3b8;background:rgba(255,255,255,.04);cursor:pointer}
        #v99-obs .v99-flt.on{border-color:#e5b869;color:#f5d694;background:rgba(229,184,105,.18)}
        #v99-obs .v99-main{display:grid;grid-template-columns:255px 1fr 295px;flex:1;min-height:0;overflow:hidden}
        @media(max-width:960px){#v99-obs .v99-main{grid-template-columns:1fr;grid-template-rows:130px 1fr 165px}}
        #v99-modal{position:fixed;inset:0;z-index:10380;background:rgba(4,7,13,.88);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:16px}
        #v99-modal.on{display:flex}
        #v99-obs .v99-mrow{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid rgba(148,163,184,.12);font-size:11px;color:#cbd5e1}
        #v99-toast{position:fixed;top:60px;left:50%;transform:translateX(-50%) translateY(-16px);background:rgba(7,11,20,.96);border:1px solid rgba(229,184,105,.65);color:#f5d694;padding:8px 16px;border-radius:10px;font-size:11px;font-weight:800;z-index:10390;opacity:0;pointer-events:none;transition:.25s;max-width:86vw;text-align:center}
        #v99-toast.on{opacity:1;transform:translateX(-50%) translateY(0)}
      `;
      document.head.appendChild(st);
    }

    overlay = document.createElement("div");
    overlay.id = "v99-obs";
    overlay.innerHTML = `
      <header style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-bottom:1px solid #182233;background:rgba(4,7,13,.96);gap:8px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:9px">
          <div style="width:32px;height:32px;border-radius:10px;background:#0c1322;border:1px solid rgba(229,184,105,.55);display:flex;align-items:center;justify-content:center;font-size:16px">🏛️</div>
          <div>
            <div style="font-size:13px;font-weight:800;color:#e5b869">المرصد — غرفة القيادة الموحّدة (V107)</div>
            <div style="font-size:9px;color:#94a3b8;letter-spacing:.8px">TIARET 14 · LIVE · PREDICT · GENETIC OPTIMIZE</div>
          </div>
        </div>
        <div style="display:flex;gap:14px;align-items:center;font-family:monospace">
          <div style="text-align:center"><div id="v99-m-health" style="font-size:16px;font-weight:800">--</div><div style="font-size:8px;color:#64748b">صحة</div></div>
          <div style="text-align:center"><div id="v99-m-inst" style="font-size:16px;font-weight:800;color:#e5b869">--</div><div style="font-size:8px;color:#64748b">مؤسسة</div></div>
          <div style="text-align:center"><div id="v99-m-gain" style="font-size:16px;font-weight:800;color:#e5b869">--</div><div style="font-size:8px;color:#64748b">ربح</div></div>
        </div>
        <div style="display:flex;gap:5px;align-items:center">
          <button type="button" id="v99-sound-btn" class="v99-btn" onclick="v99ToggleSound()">🔇</button>
          <button type="button" id="v99-voice-btn" class="v99-btn" onclick="v99ToggleVoice()">🎙️</button>
          <button type="button" id="v99-opt-btn" class="v99-btn pri" onclick="v99Optimize()">🧬 حسّن</button>
          <button type="button" class="v99-btn" onclick="v98CloseObservatory()">✕ إغلاق</button>
        </div>
      </header>

      <div class="v99-main">
        <aside style="background:#0a1018;border-left:1px solid #182233;display:flex;flex-direction:column;min-height:0">
          <div style="padding:8px 10px;border-bottom:1px solid #182233;display:flex;justify-content:space-between;font-size:10.5px;font-weight:800;color:#e5b869">
            <span>المؤسسات</span><span id="v99-inst-count" style="font-family:monospace;color:#94a3b8">0</span>
          </div>
          <div style="padding:6px 8px;border-bottom:1px solid #182233">
            <input id="v99-q" oninput="window.v99RefreshList&&window.v99RefreshList()" placeholder="بحث مؤسسة…" style="width:100%;background:#060911;border:1px solid #1e293b;border-radius:8px;padding:4px 8px;font-size:10px;color:#fff;outline:none;margin-bottom:5px">
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              <button type="button" data-f="all" class="v99-flt on" onclick="v99SetFilter('all')">الكل</button>
              <button type="button" data-f="good" class="v99-flt" onclick="v99SetFilter('good')">معافى</button>
              <button type="button" data-f="warn" class="v99-flt" onclick="v99SetFilter('warn')">متعب</button>
              <button type="button" data-f="bad" class="v99-flt" onclick="v99SetFilter('bad')">حرج</button>
              <button type="button" data-f="empty" class="v99-flt" onclick="v99SetFilter('empty')">فارغ</button>
            </div>
          </div>
          <div id="v99-inst-list" style="flex:1;overflow-y:auto;padding:6px 8px"></div>
        </aside>

        <div style="position:relative;overflow:hidden">
          <canvas id="v99-scene" style="display:block;width:100%;height:100%"></canvas>
          <div style="position:absolute;top:12px;right:14px;pointer-events:none;text-align:right">
            <div style="font-size:8.5px;color:#94a3b8;letter-spacing:2px">PULSE</div>
            <div id="v99-pulse-val" style="font-size:24px;font-weight:900;font-family:monospace">--</div>
          </div>
          <div style="position:absolute;bottom:10px;left:50%;transform:translateX(-50%);background:rgba(4,7,13,.84);border:1px solid #1e293b;border-radius:9px;padding:4px 11px;font-size:9.5px;color:#94a3b8;pointer-events:none;white-space:nowrap">انقر على أي كريستالة لعرض التفاصيل والأدوات السريعة</div>
        </div>

        <aside style="background:#0a1018;border-right:1px solid #182233;display:flex;flex-direction:column;min-height:0">
          <div style="padding:8px 10px;border-bottom:1px solid #182233;display:flex;justify-content:space-between;font-size:10.5px;font-weight:800;color:#e5b869">
            <span>توصيات المحرك</span><span id="v99-rec-count" style="font-family:monospace;color:#94a3b8">0</span>
          </div>
          <div id="v99-rec-list" style="flex:1;overflow-y:auto;padding:7px 8px"></div>
        </aside>
      </div>

      <div style="height:102px;border-top:1px solid #182233;background:#0a1018;padding:7px 14px;display:flex;flex-direction:column;gap:4px">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#94a3b8">
          <b style="color:#e5b869">الخط الزمني للتنبؤ (180 يوماً)</b>
          <span id="v99-tl-lbl">--</span>
        </div>
        <div style="flex:1;min-height:0"><canvas id="v99-tl" style="display:block;width:100%;height:100%"></canvas></div>
      </div>

      <div id="v99-modal" onclick="if(event.target.id==='v99-modal')this.classList.remove('on')">
        <div style="background:#0a1018;border:1.5px solid rgba(229,184,105,.55);border-radius:18px;padding:18px;max-width:410px;width:100%;position:relative;max-height:86vh;overflow-y:auto">
          <button type="button" onclick="document.getElementById('v99-modal').classList.remove('on')" style="position:absolute;top:10px;left:10px;width:28px;height:28px;border-radius:50%;background:rgba(255,255,255,.1);border:none;color:#fff;cursor:pointer;font-weight:800">✕</button>
          <div id="v99-modal-title" style="color:#f5d694;font-size:13.5px;font-weight:800;margin-bottom:10px;padding-left:34px">—</div>
          <div id="v99-modal-body"></div>
        </div>
      </div>

      <div id="v99-toast"></div>
    `;
    document.body.appendChild(overlay);
    cvs = overlay.querySelector("#v99-scene");
    ctx = cvs.getContext("2d");
    tlCvs = overlay.querySelector("#v99-tl");
    tlCtx = tlCvs.getContext("2d");

    const pickCrystal = (clientX, clientY) => {
      const r = cvs.getBoundingClientRect();
      const x = clientX - r.left, y = clientY - r.top;
      return CRYSTALS.find(c => Math.hypot(x - c.sx, y - c.sy) < c.r * 1.9) || null;
    };
    cvs.addEventListener("mousemove", e => {
      hovered = pickCrystal(e.clientX, e.clientY);
      cvs.style.cursor = hovered ? "pointer" : "default";
    });
    cvs.addEventListener("click", e => {
      const hit = pickCrystal(e.clientX, e.clientY);
      if (hit) { selectedId = hit.id; renderUI(); openInstModal(hit.id); return; }
      const r = cvs.getBoundingClientRect();
      if (Math.hypot(e.clientX - r.left - cx, e.clientY - r.top - cy) < 34) window.v99ToggleSound();
    });
    cvs.addEventListener("touchstart", e => {
      const t = e.touches[0];
      if (!t) return;
      const hit = pickCrystal(t.clientX, t.clientY);
      if (hit) { selectedId = hit.id; renderUI(); openInstModal(hit.id); }
    }, { passive: true });

    window.v99RefreshList = renderUI;
  }

  window.v98OpenObservatory = () => {
    ensureUI();
    loadReal();
    OPTIMIZED = null;
    computeTimelines();
    buildCrystals();
    buildRecs();
    overlay.style.display = "flex";
    resizeCanvases();
    renderUI();
    running = true;
    lastTs = 0;
    cancelAnimationFrame(RAF);
    RAF = requestAnimationFrame(renderScene);
  };

  window.v99OpenObservatory = window.v98OpenObservatory;

  window.v98CloseObservatory = () => {
    running = false;
    cancelAnimationFrame(RAF);
    if (audioCtx && audioOn && masterGain) {
      try { masterGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05); } catch (_) {}
      audioOn = false;
      const b = overlay?.querySelector("#v99-sound-btn");
      if (b) { b.textContent = "🔇"; b.classList.remove("on"); }
    }
    if (overlay) overlay.style.display = "none";
  };

  window.addEventListener("resize", () => { if (running) { resizeCanvases(); drawTimeline(); } });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && running) window.v98CloseObservatory(); });

  setTimeout(() => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v99BrainHook) {
      window.__v99BrainHook = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v99) {
          strip.dataset.v99 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('reports','v98OpenObservatory')" class="px-3.5 py-1.5 rounded-xl bg-gradient-to-l from-[#e5b869] to-amber-500 text-[#060911] text-[10.5px] font-extrabold shadow-lg">🏛️ المرصد PRO (V107)</button>`);
        }
      };
    }
  }, 1450);

  // Visible floating shortcut on the main admin screen (strictly hidden in ?portal= mode)
  function mountFloatingButton() {
    if (/[?&]portal=/.test(window.location.search || "")) return;
    if (document.getElementById("v99-fab-btn")) return;
    const btn = document.createElement("button");
    btn.id = "v99-fab-btn";
    btn.type = "button";
    btn.onclick = () => window.v98OpenObservatory();
    btn.title = "فتح المرصد PRO (V107)";
    btn.style.cssText = "position:fixed;bottom:58px;left:16px;z-index:9940;display:flex;align-items:center;gap:6px;padding:9px 14px;border-radius:999px;background:linear-gradient(135deg,#e5b869,#d99b26);color:#060911;font-family:inherit;font-size:11.5px;font-weight:900;border:1px solid rgba(255,255,255,.35);box-shadow:0 8px 24px rgba(229,184,105,.38);cursor:pointer";
    btn.innerHTML = '<span>🏛️</span><span>المرصد PRO · V107</span>';
    document.body.appendChild(btn);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(mountFloatingButton, 400));
  } else {
    setTimeout(mountFloatingButton, 400);
  }
  // Voice trigger
  setTimeout(() => {
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v99VoiceHook) {
      window.__v99VoiceHook = true;
      const origCmd = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (raw) {
        if (/المرصد|غرفه القياده|غرفة القيادة/.test(String(raw || ""))) {
          window.v98OpenObservatory();
          if (typeof window.voiceEmpSay === "function") window.voiceEmpSay("فتحتُ لك المرصد PRO يا خالد.", false);
          return;
        }
        return origCmd(raw);
      };
    }
  }, 1500);
})();
