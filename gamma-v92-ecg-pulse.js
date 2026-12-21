/* Gamma V93 — Unified Living Heart + Orbit + ECG Pulse Monitor
   Synthesized from Khaled's V91 & V92/V93 prototypes:
   - HiDPI razor-sharp Canvas (devicePixelRatio capped at 2)
   - Smooth RGB color interpolation across Calm / Vigil / Crisis
   - 35 real Tiaret institutions orbiting the central beating core (POF7A excluded)
   - Curved Bezier synapses with luminous energy particles flowing to the heart
   - Full Web Audio API soundscape (subtle A1+E2 drone + double heartbeat + crisis ping)
   - Bottom live P-Q-R-S-T ECG strip + interactive touch/click node card + V88/V90 actions */
(() => {
  "use strict";

  const CFG = {
    bg: "#04070d",
    heartR: 42,
    orbitR: 160,
    gold: "#e5b869",
    colors: {
      calm: { main: "#34d399", rgb: [52, 211, 153] },
      vigil: { main: "#f59e0b", rgb: [245, 158, 11] },
      crisis: { main: "#fb7185", rgb: [251, 113, 133] }
    }
  };

  let overlay = null, cvs = null, ctx = null, RAF = 0;
  let W = 0, H = 0, DPR = 1, cx = 0, cy = 0;
  let running = false, hovered = null, audioOn = false;
  let INST = [], MOOD = "calm", avgHealth = 100;
  let colorCurrent = [52, 211, 153];
  let atmosphere = [], bloodCells = [];
  let lastFrame = 0, time = 0, scrollX = 0, lastBeatAt = 0;
  let audioCtx = null, masterGain = null;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const num = (...v) => { for (const x of v) { const n = Number(x); if (!isNaN(n)) return n; } return 0; };
  const rgba = (arr, a) => `rgba(${Math.round(arr[0])},${Math.round(arr[1])},${Math.round(arr[2])},${a})`;

  function interpolateColor(target, dt) {
    const k = Math.min(1, dt * 2.5);
    for (let i = 0; i < 3; i++) colorCurrent[i] += (target[i] - colorCurrent[i]) * k;
  }

  function resize() {
    if (!cvs || !ctx) return;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cvs.width = W * DPR; cvs.height = H * DPR;
    cvs.style.width = W + "px"; cvs.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cx = W / 2; cy = H * 0.43;
    CFG.orbitR = Math.min(W, H) * 0.29;
  }

  function computeHealth() {
    const insts = (typeof state !== "undefined" && state && Array.isArray(state.institutions))
      ? state.institutions.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"))
      : [];
    const staff = (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
    const N = insts.length || 1;
    INST = insts.map((inst, i) => {
      const id = String(inst.id ?? inst.code ?? inst.token ?? i);
      const own = staff.filter(s => String(s.instId ?? s.institutionId ?? s.institution ?? s.inst ?? s.instCode ?? "") === id);
      let req = 0, done = 0;
      own.forEach(s => {
        req += num(s.requiredHours, s.required_h, s.req, s.reqH);
        done += num(s.completedHours, s.completed_h, s.done, s.doneH);
      });
      const health = req > 0 ? Math.min(100, Math.round((done / req) * 100)) : 50;
      return {
        id,
        name: String(inst.name || inst.code || ("مؤسسة " + (i + 1))),
        code: String(inst.code || ""),
        health, req, done, staffCount: own.length,
        angle: (i / N) * Math.PI * 2 - Math.PI / 2,
        orbitFactor: 0.78 + (i % 3) * 0.14,
        phase: Math.random() * Math.PI * 2,
        angVel: 0.00038 * (i % 2 === 0 ? 1 : -1),
        screenX: cx, screenY: cy
      };
    });
    avgHealth = INST.length ? INST.reduce((s, i) => s + i.health, 0) / INST.length : 50;
    MOOD = avgHealth >= 65 ? "calm" : avgHealth >= 35 ? "vigil" : "crisis";
    updateHUD();
  }

  function updateHUD() {
    const b = document.getElementById("v93-badge");
    if (b) {
      b.textContent = MOOD === "calm" ? "💚 هادئ" : MOOD === "vigil" ? "⚠️ يقظة" : "🚨 أزمة";
      const col = CFG.colors[MOOD].main;
      b.style.color = col;
      b.style.borderColor = rgba(CFG.colors[MOOD].rgb, 0.5);
      b.style.background = rgba(CFG.colors[MOOD].rgb, 0.14);
    }
    const ch = document.getElementById("v93-ch");
    const ct = document.getElementById("v93-ct");
    const cs = document.getElementById("v93-cs");
    if (ch) ch.textContent = INST.filter(i => i.health >= 70).length;
    if (ct) ct.textContent = INST.filter(i => i.health >= 40 && i.health < 70).length;
    if (cs) cs.textContent = INST.filter(i => i.health < 40).length;
    const bpmEl = document.getElementById("v93-bpm");
    if (bpmEl) {
      bpmEl.textContent = MOOD === "crisis" ? 115 : MOOD === "vigil" ? 75 : 58;
      bpmEl.style.color = CFG.colors[MOOD].main;
    }
  }

  // ===== WEB AUDIO SOUNDSCAPE =====
  function initAudio() {
    if (audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.24;
      masterGain.connect(audioCtx.destination);
      // Ambient A1 + E2 drone with gentle LFO
      const droneGain = audioCtx.createGain();
      droneGain.gain.value = 0.08;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass"; filter.frequency.value = 320;
      const o1 = audioCtx.createOscillator(); o1.type = "sine"; o1.frequency.value = 55;
      const o2 = audioCtx.createOscillator(); o2.type = "sine"; o2.frequency.value = 82.4;
      o1.connect(filter); o2.connect(filter); filter.connect(droneGain); droneGain.connect(masterGain);
      o1.start(); o2.start();
      const lfo = audioCtx.createOscillator(); lfo.frequency.value = 0.12;
      const lfoG = audioCtx.createGain(); lfoG.gain.value = 0.035;
      lfo.connect(lfoG); lfoG.connect(droneGain.gain); lfo.start();
    } catch (_) {}
  }
  function playHeartbeat() {
    if (!audioOn || !audioCtx) return;
    const now = audioCtx.currentTime;
    const s1 = audioCtx.createOscillator(), g1 = audioCtx.createGain();
    s1.type = "sine"; s1.frequency.setValueAtTime(85, now); s1.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    g1.gain.setValueAtTime(0.5, now); g1.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    s1.connect(g1); g1.connect(masterGain); s1.start(now); s1.stop(now + 0.16);
    setTimeout(() => {
      if (!audioCtx || !audioOn) return;
      const t2 = audioCtx.currentTime;
      const s2 = audioCtx.createOscillator(), g2 = audioCtx.createGain();
      s2.type = "sine"; s2.frequency.setValueAtTime(125, t2); s2.frequency.exponentialRampToValueAtTime(60, t2 + 0.06);
      g2.gain.setValueAtTime(0.32, t2); g2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.11);
      s2.connect(g2); g2.connect(masterGain); s2.start(t2); s2.stop(t2 + 0.12);
    }, 110);
  }
  function playPing(freq) {
    if (!audioOn || !audioCtx) return;
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = "triangle"; o.frequency.value = freq || 740;
    g.gain.setValueAtTime(0.001, now); g.gain.exponentialRampToValueAtTime(0.12, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    o.connect(g); g.connect(masterGain); o.start(now); o.stop(now + 0.24);
  }

  window.v93ToggleSound = () => {
    initAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    audioOn = !audioOn;
    if (masterGain) masterGain.gain.value = audioOn ? 0.24 : 0;
    const btn = document.getElementById("v93-sound-btn");
    if (btn) btn.textContent = audioOn ? "🔊 الصوت مفعّل" : "🔇 مكتوم";
  };

  window.v93Refresh = () => {
    computeHealth();
    playPing(660);
    const toast = document.getElementById("v93-toast");
    if (toast) {
      toast.textContent = `⟳ تم تحديث نبض ${INST.length} مؤسسة معتمدة`;
      toast.style.opacity = "1";
      clearTimeout(window.v93Refresh._t);
      window.v93Refresh._t = setTimeout(() => { toast.style.opacity = "0"; }, 2200);
    }
  };

  function ensureUI() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.id = "v93-pulse-overlay";
    overlay.setAttribute("dir", "rtl");
    overlay.style.cssText = "position:fixed;inset:0;z-index:10290;display:none;background:#04070d;color:#f1f5f9;font-family:Cairo,system-ui,sans-serif;overflow:hidden";
    overlay.innerHTML = `
      <canvas id="v93-scene" style="position:fixed;inset:0;width:100vw;height:100vh;z-index:1"></canvas>
      <div style="position:fixed;top:16px;right:18px;z-index:10;pointer-events:none;text-align:right">
        <div style="font-size:13.5px;font-weight:800;color:#f5d694">💓 نبض القطاع الموحّد</div>
        <div style="font-size:10px;color:#94a3b8;margin-top:2px">ADMIN INTELLIGENCE OS · تيارت 1400</div>
      </div>
      <div style="position:fixed;top:14px;left:16px;z-index:10;display:flex;align-items:center;gap:12px">
        <div style="text-align:left;pointer-events:none">
          <div id="v93-bpm" style="font-size:40px;font-weight:900;line-height:.9;font-variant-numeric:tabular-nums;color:#34d399">--</div>
          <div style="font-size:9px;color:#64748b;letter-spacing:2px">BPM</div>
        </div>
        <button type="button" onclick="v92CloseEcg()" style="padding:7px 12px;border-radius:11px;background:rgba(244,63,94,0.22);border:1px solid rgba(251,113,133,0.5);color:#fecdd3;font-size:11.5px;font-weight:800;cursor:pointer">✕ إغلاق</button>
      </div>
      <div id="v93-toast" style="position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:20;padding:7px 16px;border-radius:999px;background:rgba(6,9,17,0.94);border:1px solid rgba(229,184,105,0.5);color:#f5d694;font-size:11px;font-weight:700;opacity:0;pointer-events:none;transition:opacity 0.25s"></div>
      <div style="position:fixed;bottom:14px;left:16px;right:16px;z-index:10;display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:8px;pointer-events:none">
        <div style="font-size:10.5px;color:#cbd5e1;line-height:1.75">
          <div><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#34d399;margin-left:5px;box-shadow:0 0 6px #34d399"></span><b id="v93-ch">0</b> سليمة</div>
          <div><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#f59e0b;margin-left:5px;box-shadow:0 0 6px #f59e0b"></span><b id="v93-ct">0</b> متعبة</div>
          <div><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#fb7185;margin-left:5px;box-shadow:0 0 6px #fb7185"></span><b id="v93-cs">0</b> حرجة</div>
        </div>
        <span id="v93-badge" style="padding:5px 14px;border-radius:999px;font-size:11px;font-weight:800;background:rgba(52,211,153,.14);border:1px solid rgba(52,211,153,.45);color:#34d399">💚 هادئ</span>
        <div style="display:flex;gap:6px;pointer-events:auto;flex-wrap:wrap">
          <button type="button" id="v93-sound-btn" onclick="v93ToggleSound()" style="background:rgba(12,19,34,.9);border:1px solid rgba(229,184,105,.45);color:#f5d694;padding:7px 12px;border-radius:10px;font-size:10.5px;font-weight:700;cursor:pointer">🔇 مكتوم</button>
          <button type="button" onclick="v93Refresh()" style="background:rgba(12,19,34,.9);border:1px solid rgba(229,184,105,.45);color:#f5d694;padding:7px 12px;border-radius:10px;font-size:10.5px;font-weight:700;cursor:pointer">⟳ تحديث</button>
        </div>
      </div>
      <div id="v93-card" style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:30;display:none;width:min(90vw,350px);border-radius:20px;background:rgba(6,9,17,.97);border:1.5px solid rgba(229,184,105,.6);padding:18px;box-shadow:0 28px 72px rgba(0,0,0,.88);backdrop-filter:blur(20px)"></div>
    `;
    document.body.appendChild(overlay);
    cvs = document.getElementById("v93-scene");
    ctx = cvs.getContext("2d");

    atmosphere = Array.from({ length: 70 }, () => ({
      x: Math.random(), y: Math.random(),
      vx: (Math.random() - 0.5) * 0.00018, vy: (Math.random() - 0.5) * 0.00018,
      size: Math.random() * 1.4 + 0.35, alpha: Math.random() * 0.28 + 0.08
    }));

    const hitTest = (x, y) => {
      for (const i of INST) {
        const dx = x - i.screenX, dy = y - i.screenY;
        if (dx * dx + dy * dy < 24 * 24) return i;
      }
      return null;
    };
    const handleTap = (clientX, clientY) => {
      const r = cvs.getBoundingClientRect();
      const x = clientX - r.left, y = clientY - r.top;
      const inst = hitTest(x, y);
      if (inst) { showCard(inst); return; }
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy < CFG.heartR * CFG.heartR * 2.0) window.v93ToggleSound();
    };
    cvs.addEventListener("mousemove", e => {
      const r = cvs.getBoundingClientRect();
      hovered = hitTest(e.clientX - r.left, e.clientY - r.top);
      cvs.style.cursor = hovered ? "pointer" : "default";
    });
    cvs.addEventListener("click", e => handleTap(e.clientX, e.clientY));
    cvs.addEventListener("touchstart", e => {
      if (e.touches && e.touches[0]) handleTap(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
  }

  function showCard(inst) {
    const c = document.getElementById("v93-card");
    if (!c) return;
    const col = inst.health >= 70 ? "#34d399" : inst.health >= 40 ? "#f59e0b" : "#fb7185";
    const status = inst.health >= 70 ? "سليمة" : inst.health >= 40 ? "متعبة" : "حرجة";
    c.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px">
        <b style="color:#f5d694;font-size:13px">${esc(inst.name)}</b>
        <button type="button" onclick="document.getElementById('v93-card').style.display='none'" style="background:rgba(255,255,255,0.1);border:none;color:#fff;width:26px;height:26px;border-radius:50%;cursor:pointer;font-weight:800">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;font-size:11.5px;margin-bottom:12px">
        <div>الصحة: <b style="color:${col}">${inst.health}% (${status})</b></div>
        <div>الأساتذة: <b>${inst.staffCount}</b></div>
        <div>المطلوب: <b>${inst.req} س</b></div>
        <div>المنجز: <b>${inst.done} س</b></div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${typeof window.openV88TempLinksModal === "function" ? `<button type="button" onclick="v92CloseEcg();openV88TempLinksModal()" style="flex:1;padding:6px 8px;border-radius:10px;background:rgba(229,184,105,0.2);border:1px solid rgba(229,184,105,0.45);color:#f5d694;font-size:10.5px;font-weight:700;cursor:pointer">⏱️ رابط مؤقت</button>` : ""}
        ${typeof window.openV90OmegaSuite === "function" ? `<button type="button" onclick="v92CloseEcg();openV90OmegaSuite()" style="flex:1;padding:6px 8px;border-radius:10px;background:rgba(56,189,248,0.18);border:1px solid rgba(56,189,248,0.45);color:#bae6fd;font-size:10.5px;font-weight:700;cursor:pointer">👑 تدقيق قانوني</button>` : ""}
      </div>
    `;
    c.style.display = "block";
    if (typeof voiceEmpSay === "function") {
      voiceEmpSay(`${inst.name}: صحتها ${inst.health} بالمئة، حالتها ${status}.`, false);
    }
  }

  function render(now) {
    if (!running || !cvs) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now; time += dt;
    interpolateColor(CFG.colors[MOOD].rgb, dt);

    // Background glow + subtle grid
    const bgGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.78);
    bgGrad.addColorStop(0, rgba(colorCurrent, 0.08));
    bgGrad.addColorStop(0.45, "rgba(12,19,34,0.30)");
    bgGrad.addColorStop(1, CFG.bg);
    ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(56,189,248,0.03)"; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 44) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 44) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // Atmosphere dust
    ctx.fillStyle = CFG.gold;
    for (const p of atmosphere) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x = 1; if (p.x > 1) p.x = 0;
      if (p.y < 0) p.y = 1; if (p.y > 1) p.y = 0;
      ctx.globalAlpha = p.alpha;
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Orbit ring
    ctx.strokeStyle = "rgba(148,163,184,0.08)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, CFG.orbitR, 0, Math.PI * 2); ctx.stroke();

    // Orbiting institutions + curved connectors
    for (const inst of INST) {
      inst.angle += inst.angVel * dt * 60;
      const rad = CFG.orbitR * inst.orbitFactor;
      const x = cx + Math.cos(inst.angle) * rad;
      const y = cy + Math.sin(inst.angle) * rad;
      inst.screenX = x; inst.screenY = y;
      const col = inst.health >= 70 ? CFG.colors.calm : inst.health >= 40 ? CFG.colors.vigil : CFG.colors.crisis;
      const size = 5 + (inst.health / 100) * 6.5;

      const midX = (cx + x) / 2 + Math.cos(inst.angle + Math.PI / 2) * 30;
      const midY = (cy + y) / 2 + Math.sin(inst.angle + Math.PI / 2) * 30;
      ctx.strokeStyle = rgba(col.rgb, 0.08 + (inst.health / 100) * 0.10); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(midX, midY, x, y); ctx.stroke();

      const grd = ctx.createRadialGradient(x, y, 0, x, y, size * 4.2);
      grd.addColorStop(0, rgba(col.rgb, 0.55));
      grd.addColorStop(0.45, rgba(col.rgb, 0.16));
      grd.addColorStop(1, rgba(col.rgb, 0));
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, size * 4.2, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = col.main; ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();

      if (inst.health < 40) {
        const p = Math.sin(time * 4 + inst.phase) * 0.25 + 1;
        ctx.strokeStyle = rgba(col.rgb, 0.48); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(x, y, size * 2.1 * p, 0, Math.PI * 2); ctx.stroke();
      }
      if (inst === hovered) {
        ctx.strokeStyle = rgba(col.rgb, 0.95); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, size * 2.4, 0, Math.PI * 2); ctx.stroke();
      }
      if (inst.health < 60 || inst === hovered) {
        ctx.font = "700 9.5px Cairo, system-ui, sans-serif";
        ctx.fillStyle = inst === hovered ? "#f5d694" : "rgba(241,245,249,0.8)";
        ctx.textAlign = "center";
        const lbl = inst.name.replace(/^المعهد الوطني المتخصص في التكوين المهني\s*/g, "م.و.م ").replace(/^مركز التكوين المهني والتمهين\s*/g, "م.ت.م ");
        ctx.fillText(lbl.slice(0, 18), x, y + (Math.sin(inst.angle) > 0 ? 21 : -12));
      }
    }

    // Flowing energy particles ("blood cells") toward the heart
    if (Math.random() < 0.055 && INST.length) {
      const inst = INST[Math.floor(Math.random() * INST.length)];
      const col = inst.health >= 70 ? CFG.colors.calm : inst.health >= 40 ? CFG.colors.vigil : CFG.colors.crisis;
      bloodCells.push({
        sx: inst.screenX, sy: inst.screenY, progress: 0,
        speed: 0.008 + Math.random() * 0.005,
        ctrlX: cx + (Math.random() - 0.5) * 90, ctrlY: cy + (Math.random() - 0.5) * 90,
        color: col.rgb, size: 1.5 + Math.random() * 1.3
      });
    }
    for (let i = bloodCells.length - 1; i >= 0; i--) {
      const c = bloodCells[i];
      c.progress += c.speed * dt * 60;
      if (c.progress >= 1) { bloodCells.splice(i, 1); continue; }
      const p = c.progress, inv = 1 - p;
      const x = inv * inv * inv * c.sx + 3 * inv * inv * p * (c.sx + c.ctrlX) / 2 + 3 * inv * p * p * (cx + c.ctrlX) / 2 + p * p * p * cx;
      const y = inv * inv * inv * c.sy + 3 * inv * inv * p * (c.sy + c.ctrlY) / 2 + 3 * inv * p * p * (cy + c.ctrlY) / 2 + p * p * p * cy;
      ctx.fillStyle = rgba(c.color, 0.85 * (1 - p * 0.55));
      ctx.beginPath(); ctx.arc(x, y, c.size * (1 - p * 0.35), 0, Math.PI * 2); ctx.fill();
    }

    // Central beating heart core
    const beatPeriod = MOOD === "crisis" ? 0.52 : MOOD === "vigil" ? 0.92 : 1.25;
    const bphase = (now / 1000) % beatPeriod;
    let pulse = 0;
    if (bphase < 0.14) pulse = Math.sin((bphase / 0.14) * Math.PI) * 0.36;
    else if (bphase > 0.28 && bphase < 0.42) pulse = Math.sin(((bphase - 0.28) / 0.14) * Math.PI) * 0.20;
    const r = CFG.heartR * (1 + pulse + Math.sin(time * 2.1) * 0.015);

    const gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.7);
    gg.addColorStop(0, rgba(colorCurrent, 0.62));
    gg.addColorStop(0.4, rgba(colorCurrent, 0.22));
    gg.addColorStop(1, rgba(colorCurrent, 0));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(cx, cy, r * 2.7, 0, Math.PI * 2); ctx.fill();

    const cg = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.28, 0, cx, cy, r);
    cg.addColorStop(0, "#ffffff");
    cg.addColorStop(0.35, rgba(colorCurrent, 0.95));
    cg.addColorStop(1, rgba(colorCurrent, 0.45));
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();

    if (pulse > 0.08) {
      const ra = Math.max(0, 1 - pulse * 2.2);
      ctx.strokeStyle = rgba(colorCurrent, ra * 0.68); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, r * 1.55, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = "#04070d"; ctx.font = "800 11px Cairo, system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("غاما", cx, cy);

    if (bphase < 0.06 && now - lastBeatAt > beatPeriod * 1000 - 80) {
      lastBeatAt = now;
      if (audioOn) playHeartbeat();
      if (MOOD === "crisis" && audioOn) setTimeout(() => playPing(880), 200);
    }

    // Bottom live P-Q-R-S-T EKG strip
    const ekgY = H - 122, amp = MOOD === "crisis" ? 34 : MOOD === "vigil" ? 26 : 20;
    const speed = 150; scrollX += speed * dt;
    ctx.strokeStyle = rgba(colorCurrent, 0.95); ctx.lineWidth = 2;
    ctx.shadowBlur = 12; ctx.shadowColor = rgba(colorCurrent, 0.78);
    ctx.beginPath();
    for (let x = 0; x < W; x += 2) {
      const t = (x - scrollX) / speed, cyc = ((t % 1) + 1) % 1;
      let y = 0;
      if (cyc > 0.08 && cyc < 0.18) y = Math.sin((cyc - 0.08) / 0.1 * Math.PI) * amp * 0.28;
      else if (cyc > 0.26 && cyc < 0.30) y = -amp * 0.28 * Math.sin((cyc - 0.26) / 0.04 * Math.PI);
      else if (cyc > 0.30 && cyc < 0.35) y = amp * 1.45 * Math.sin((cyc - 0.30) / 0.05 * Math.PI);
      else if (cyc > 0.35 && cyc < 0.40) y = -amp * 0.45 * Math.sin((cyc - 0.35) / 0.05 * Math.PI);
      else if (cyc > 0.48 && cyc < 0.68) y = Math.sin((cyc - 0.48) / 0.2 * Math.PI) * amp * 0.45;
      if (MOOD === "crisis") y += (Math.random() - 0.5) * 4.5;
      const py = ekgY + 34 - y;
      if (x === 0) ctx.moveTo(x, py); else ctx.lineTo(x, py);
    }
    ctx.stroke(); ctx.shadowBlur = 0;

    RAF = requestAnimationFrame(render);
  }

  window.v92OpenEcg = () => {
    ensureUI();
    resize();
    computeHealth();
    overlay.style.display = "block";
    running = true;
    lastFrame = performance.now();
    lastBeatAt = 0;
    cancelAnimationFrame(RAF);
    RAF = requestAnimationFrame(render);
  };
  window.v92CloseEcg = () => {
    running = false;
    cancelAnimationFrame(RAF);
    if (overlay) overlay.style.display = "none";
  };

  window.addEventListener("resize", () => { if (running) resize(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") window.v92CloseEcg(); });

  setTimeout(() => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v93BrainHook) {
      window.__v93BrainHook = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v93) {
          strip.dataset.v93 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('reports','v92OpenEcg')" class="px-3 py-1.5 rounded-xl bg-gradient-to-l from-rose-500/25 to-amber-500/20 border border-[#e5b869]/65 text-[10.5px] text-[#f5d694] font-extrabold">💓 نبض القطاع الموحّد (V93)</button>`);
        }
      };
    }
  }, 1150);
})();
