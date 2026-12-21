/* Gamma V91 OMEGA+ — The Living Sector Organism (القطاع الحي · ولاية تيارت 1400)
   Upgraded from Khaled's V91 draft:
   - Excludes POF7A permanently (35 real Tiaret institutions)
   - Mobile-friendly Close button + live resize + high z-index (10250)
   - Central luminous Gamma Core + 3 layout modes (Neural Web / Health Rings / Golden Orbit)
   - Live top HUD metrics + Filter Pills (الكل / سليمة / متعبة / حرجة)
   - Interactive Node Card with V88 Temp Link & V90 Legal Letter quick actions */
(() => {
  "use strict";

  const ORG = {
    nodes: [],
    links: [],
    stars: [],
    t: 0,
    mood: "calm",
    running: false,
    filter: "all",
    layout: "orbit", // orbit | rings | web
    hovered: null
  };

  let canvas, ctx, RAF = 0, card, hud, hint;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const num = (...v) => { for (const x of v) { const n = Number(x); if (!isNaN(n)) return n; } return 0; };

  function readState() {
    try {
      if (typeof state !== "undefined" && state && Array.isArray(state.institutions)) {
        const cleanInsts = state.institutions.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
        return { insts: cleanInsts, staff: Array.isArray(state.staff) ? state.staff : [] };
      }
    } catch (_) {}
    return { insts: [], staff: [] };
  }

  function statsOf(inst, staff) {
    const id = String(inst.id ?? inst.code ?? inst.token ?? "");
    const own = staff.filter(s => String(s.instId ?? s.institutionId ?? s.institution ?? s.inst ?? s.instCode ?? "") === id);
    let req = 0, done = 0, cov = 50;
    if (own.length) {
      own.forEach(s => {
        req += num(s.requiredHours, s.required_h, s.req, s.reqH);
        done += num(s.completedHours, s.completed_h, s.done, s.doneH);
      });
      cov = req ? Math.min(100, Math.round((done / req) * 100)) : 50;
    }
    let penalty = 0;
    try {
      const lu = JSON.parse(localStorage.getItem("voctech_v91_lastupd") || "{}");
      const ts = lu[id];
      if (ts) penalty = Math.min(40, ((Date.now() - ts) / 86400000) * 2);
    } catch (_) {}
    const h = Math.max(0, Math.min(100, Math.round(cov - penalty)));
    let lateP = Math.max(0, 90 - h);
    try {
      const lu = JSON.parse(localStorage.getItem("voctech_v91_lastupd") || "{}");
      if (!lu[id]) lateP = Math.min(99, lateP + 20);
    } catch (_) {}
    return { h, lateP: Math.min(99, Math.round(lateP)), staffCount: own.length, req, done };
  }

  function layoutTargets() {
    if (!canvas) return;
    const W = canvas.width, H = canvas.height;
    const cx = W / 2, cy = H / 2 + 12;
    const maxR = Math.min(W, H) * 0.36;
    const N = ORG.nodes.length || 1;
    ORG.nodes.forEach((n, i) => {
      if (ORG.layout === "rings") {
        // Healthy near center, critical near outer alert ring
        const ringFactor = n.h >= 70 ? 0.42 : n.h >= 40 ? 0.72 : 1.0;
        const ang = (i / N) * Math.PI * 2 + (n.h >= 70 ? 0.2 : n.h >= 40 ? 0.6 : 0);
        n.tx = cx + Math.cos(ang) * maxR * ringFactor;
        n.ty = cy + Math.sin(ang) * maxR * ringFactor;
      } else if (ORG.layout === "web") {
        const ang = (i / N) * Math.PI * 2;
        const rad = maxR * (0.48 + ((i * 37) % 52) / 100);
        n.tx = cx + Math.cos(ang) * rad;
        n.ty = cy + Math.sin(ang) * rad;
      } else {
        // Golden Orbit spiral
        const ang = i * 2.399963; // golden angle
        const rad = Math.max(66, Math.sqrt((i + 1) / N) * maxR);
        n.tx = cx + Math.cos(ang) * rad;
        n.ty = cy + Math.sin(ang) * rad;
      }
    });
  }

  function build() {
    const { insts, staff } = readState();
    const W = canvas.width, H = canvas.height;
    const cx = W / 2, cy = H / 2 + 12;
    const N = Math.min(60, insts.length || 1);

    ORG.nodes = [];
    for (let i = 0; i < N; i++) {
      const inst = insts[i] || { id: "i" + i, name: "مؤسسة " + (i + 1) };
      const st = statsOf(inst, staff);
      ORG.nodes.push({
        id: String(inst.id ?? inst.code ?? i),
        name: inst.name || inst.code || ("مؤسسة " + (i + 1)),
        commune: inst.commune || "",
        x: cx, y: cy, tx: cx, ty: cy,
        h: st.h, baseH: st.h,
        lateP: st.lateP,
        staffCount: st.staffCount,
        req: st.req, done: st.done,
        pulse: Math.random() * Math.PI * 2,
        speed: 0.02 + Math.random() * 0.02
      });
    }
    layoutTargets();

    // Create ambient starfield
    ORG.stars = Array.from({ length: 90 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 0.5 + Math.random() * 1.4,
      a: 0.15 + Math.random() * 0.5,
      tw: Math.random() * Math.PI * 2
    }));

    // Connect neighbor synapses deterministically for clean geometry
    ORG.links = [];
    for (let a = 0; a < ORG.nodes.length; a++) {
      const b = (a + 1) % ORG.nodes.length;
      const c = (a + 5) % ORG.nodes.length;
      ORG.links.push([a, b]);
      if (a % 3 === 0) ORG.links.push([a, c]);
    }

    try {
      const lu = JSON.parse(localStorage.getItem("voctech_v91_lastupd") || "{}");
      ORG.nodes.forEach(n => { if (n.h > 60) lu[n.id] = Date.now(); });
      localStorage.setItem("voctech_v91_lastupd", JSON.stringify(lu));
    } catch (_) {}
  }

  function statusOf(n) {
    return n.h >= 70 ? "ok" : n.h >= 40 ? "warn" : "bad";
  }

  function ensureUI() {
    canvas = document.getElementById("v91-organism-canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = "v91-organism-canvas";
      canvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;z-index:10250;background:radial-gradient(circle at 50% 48%, #0e1930 0%, #060911 68%, #020408 100%);display:none";
      document.body.appendChild(canvas);
      canvas.addEventListener("click", onCanvasClick);
      canvas.addEventListener("mousemove", onCanvasMove);
    }
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    ctx = canvas.getContext("2d");

    if (!hud) {
      hud = document.getElementById("v91-organism-hud") || document.createElement("div");
      hud.id = "v91-organism-hud";
      hud.setAttribute("dir", "rtl");
      hud.style.cssText = "position:fixed;top:12px;left:12px;right:12px;z-index:10260;display:none;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-radius:18px;background:rgba(6,9,17,0.88);backdrop-filter:blur(12px);border:1px solid rgba(229,184,105,0.38);color:#f8fafc;font-family:Cairo,system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.5)";
      if (!hud.parentNode) document.body.appendChild(hud);
    }

    if (!hint) {
      hint = document.getElementById("v91-organism-hint") || document.createElement("div");
      hint.id = "v91-organism-hint";
      hint.setAttribute("dir", "rtl");
      hint.style.cssText = "position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:10260;display:none;padding:7px 14px;border-radius:999px;background:rgba(6,9,17,0.9);border:1px solid rgba(229,184,105,0.45);color:#f5d694;font-size:11px;font-weight:700;font-family:Cairo,system-ui,sans-serif;white-space:nowrap";
      hint.textContent = "اضغط على أي مؤسسة لعرض نبضها وإجراءاتها السريعة";
      if (!hint.parentNode) document.body.appendChild(hint);
    }
  }

  function renderHud() {
    if (!hud) return;
    const total = ORG.nodes.length;
    const ok = ORG.nodes.filter(n => n.h >= 70).length;
    const warn = ORG.nodes.filter(n => n.h >= 40 && n.h < 70).length;
    const bad = ORG.nodes.filter(n => n.h < 40).length;
    const avg = total ? Math.round(ORG.nodes.reduce((s, n) => s + n.h, 0) / total) : 0;

    const pill = (key, label, activeBg) =>
      `<button type="button" onclick="v91SetFilter('${key}')" style="padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid ${ORG.filter === key ? activeBg : "rgba(255,255,255,0.16)"};background:${ORG.filter === key ? activeBg : "rgba(12,19,34,0.8)"};color:${ORG.filter === key ? "#060911" : "#f1f5f9"}">${label}</button>`;

    const layoutName = ORG.layout === "orbit" ? "مدار ذهبي" : ORG.layout === "rings" ? "حلقات الصحة" : "شبكة عصبية";

    hud.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <div style="font-size:13px;font-weight:800;color:#f5d694">🌌 القطاع الحي · تيارت 1400</div>
        <span style="font-size:11px;color:#cbd5e1">الصحة: <b style="color:${avg >= 70 ? "#34d399" : avg >= 40 ? "#fbbf24" : "#fb7185"}">${avg}%</b></span>
        <div style="display:flex;gap:5px;flex-wrap:wrap">
          ${pill("all", `الكل (${total})`, "#e5b869")}
          ${pill("ok", `سليمة (${ok})`, "#34d399")}
          ${pill("warn", `متعبة (${warn})`, "#fbbf24")}
          ${pill("bad", `حرجة (${bad})`, "#fb7185")}
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
        <button type="button" onclick="v91CycleLayout()" style="padding:5px 10px;border-radius:10px;font-size:11px;font-weight:700;cursor:pointer;background:rgba(56,189,248,0.18);border:1px solid rgba(56,189,248,0.45);color:#bae6fd">🧭 ${layoutName}</button>
        <button type="button" onclick="v91OrganismVerdict()" style="padding:5px 10px;border-radius:10px;font-size:11px;font-weight:700;cursor:pointer;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.45);color:#a7f3d0">🔊 تقرير النبض</button>
        <button type="button" onclick="v91CloseOrganism()" style="padding:5px 12px;border-radius:10px;font-size:11.5px;font-weight:800;cursor:pointer;background:rgba(244,63,94,0.24);border:1px solid rgba(251,113,133,0.55);color:#fecdd3">✕ إغلاق</button>
      </div>
    `;
  }

  window.v91SetFilter = (f) => { ORG.filter = f; renderHud(); };
  window.v91CycleLayout = () => {
    ORG.layout = ORG.layout === "orbit" ? "rings" : ORG.layout === "rings" ? "web" : "orbit";
    layoutTargets();
    renderHud();
  };

  function findNodeAt(x, y) {
    let hit = null, best = 9999;
    ORG.nodes.forEach(n => {
      const rad = 10 + (n.h / 100) * 10;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < rad * 1.7 && d < best) { best = d; hit = n; }
    });
    return hit;
  }

  function onCanvasMove(e) {
    if (!ORG.running) return;
    const r = canvas.getBoundingClientRect();
    ORG.hovered = findNodeAt(e.clientX - r.left, e.clientY - r.top);
    canvas.style.cursor = ORG.hovered ? "pointer" : "default";
  }

  function onCanvasClick(e) {
    if (!ORG.running) return;
    const r = canvas.getBoundingClientRect();
    const hit = findNodeAt(e.clientX - r.left, e.clientY - r.top);
    if (hit) showCard(hit);
  }

  function showCard(n) {
    if (!card) {
      card = document.createElement("div");
      card.id = "v91-organism-card";
      card.setAttribute("dir", "rtl");
      card.style.cssText = "position:fixed;bottom:56px;left:50%;transform:translateX(-50%);z-index:10270;background:rgba(6,9,17,0.96);backdrop-filter:blur(14px);border:1px solid rgba(229,184,105,0.55);border-radius:20px;padding:14px 16px;color:#f8fafc;font-size:11.5px;font-family:Cairo,system-ui,sans-serif;width:min(92vw,360px);text-align:right;box-shadow:0 22px 54px rgba(0,0,0,0.72)";
      document.body.appendChild(card);
    }
    const mood = n.h >= 70 ? "سليمة" : n.h >= 40 ? "متعبة" : "حرجة";
    const col = n.h >= 70 ? "#34d399" : n.h >= 40 ? "#fbbf24" : "#fb7185";
    card.style.display = "block";
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
        <div style="font-weight:800;color:#f5d694;font-size:12.5px">${esc(n.name)}</div>
        <button type="button" onclick="document.getElementById('v91-organism-card').style.display='none'" style="background:rgba(255,255,255,0.1);border:none;color:#fff;width:24px;height:24px;border-radius:999px;cursor:pointer;font-weight:700">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;font-size:11px">
        <div>الصحة: <b style="color:${col}">${n.h}/100 (${mood})</b></div>
        <div>احتمال التأخر: <b style="color:#38bdf8">${n.lateP}%</b></div>
        <div>عدد الأساتذة: <b>${n.staffCount}</b></div>
        <div>الساعات: <b>${n.done}/${n.req} س</b></div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${typeof window.openV88TempLinksModal === "function" ? `<button type="button" onclick="v91CloseOrganism();openV88TempLinksModal()" style="flex:1;padding:6px 8px;border-radius:10px;background:rgba(229,184,105,0.2);border:1px solid rgba(229,184,105,0.5);color:#f5d694;font-size:10.5px;font-weight:700;cursor:pointer">⏱️ رابط مؤقت</button>` : ""}
        ${typeof window.openV90OmegaSuite === "function" ? `<button type="button" onclick="v91CloseOrganism();openV90OmegaSuite()" style="flex:1;padding:6px 8px;border-radius:10px;background:rgba(56,189,248,0.18);border:1px solid rgba(56,189,248,0.45);color:#bae6fd;font-size:10.5px;font-weight:700;cursor:pointer">👑 تدقيق قانوني</button>` : ""}
      </div>
    `;
    if (typeof voiceEmpSay === "function") {
      voiceEmpSay(`${n.name}: صحتها ${n.h} من مئة، وعدد الأساتذة ${n.staffCount}، واحتمال تأخرها القادم ${n.lateP} بالمئة.`, false);
    }
  }

  function drawFrame() {
    if (!ORG.running) return;
    const W = canvas.width, H = canvas.height;
    const cx = W / 2, cy = H / 2 + 12;
    ctx.clearRect(0, 0, W, H);

    // 1. Twinkling starfield
    ORG.stars.forEach(s => {
      s.tw += 0.015;
      ctx.fillStyle = `rgba(241,245,249,${s.a * (0.65 + 0.35 * Math.sin(s.tw))})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    });

    // 2. Concentric radar rings
    const maxR = Math.min(W, H) * 0.36;
    [0.42, 0.72, 1.0].forEach((f, idx) => {
      ctx.strokeStyle = idx === 2 ? "rgba(251,113,133,0.10)" : idx === 1 ? "rgba(251,191,36,0.09)" : "rgba(52,211,153,0.10)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, maxR * f, 0, Math.PI * 2); ctx.stroke();
    });

    // 3. Smooth spring interpolation toward layout targets + gentle breathing
    ORG.nodes.forEach((n, i) => {
      const floatX = Math.sin(ORG.t * 0.012 + i) * 4;
      const floatY = Math.cos(ORG.t * 0.014 + i * 1.3) * 4;
      n.x += (n.tx + floatX - n.x) * 0.06;
      n.y += (n.ty + floatY - n.y) * 0.06;
    });

    // 4. Beams from central Gamma Core to each matching node
    ORG.nodes.forEach((n, idx) => {
      const match = ORG.filter === "all" || statusOf(n) === ORG.filter;
      const hue = n.h >= 70 ? 155 : n.h >= 40 ? 40 : 350;
      ctx.strokeStyle = `hsla(${hue}, 80%, 60%, ${match ? 0.16 : 0.03})`;
      ctx.lineWidth = match ? 1 : 0.5;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(n.x, n.y); ctx.stroke();
      if (match && idx % 2 === 0) {
        const p = (ORG.t * 0.009 + idx * 0.11) % 1;
        ctx.fillStyle = `hsla(${hue}, 90%, 72%, 0.8)`;
        ctx.beginPath(); ctx.arc(cx + (n.x - cx) * p, cy + (n.y - cy) * p, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    });

    // 5. Neighbor synapses
    ORG.links.forEach(([a, b]) => {
      const A = ORG.nodes[a], B = ORG.nodes[b]; if (!A || !B) return;
      ctx.strokeStyle = "rgba(229,184,105,0.08)";
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    });

    // 6. Central Gamma Core ("قلب غاما")
    const corePulse = 24 + Math.sin(ORG.t * 0.045) * 3;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, corePulse * 2.4);
    cg.addColorStop(0, "rgba(245,214,148,0.95)");
    cg.addColorStop(0.45, "rgba(229,184,105,0.38)");
    cg.addColorStop(1, "rgba(229,184,105,0)");
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, corePulse * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#060911"; ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#f5d694"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#f5d694"; ctx.font = "800 11px Cairo, system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("غاما", cx, cy);

    // 7. Living Institution Nodes
    ORG.nodes.forEach(n => {
      const match = ORG.filter === "all" || statusOf(n) === ORG.filter;
      const alpha = match ? 1 : 0.16;
      const r = 7 + (n.h / 100) * 10 + (ORG.hovered === n ? 3 : 0);
      const hue = n.h >= 70 ? 155 : n.h >= 40 ? 40 : 350;

      ctx.save();
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, r * 2.5);
      g.addColorStop(0, `hsla(${hue},85%,66%,0.95)`);
      g.addColorStop(0.5, `hsla(${hue},80%,46%,0.40)`);
      g.addColorStop(1, `hsla(${hue},80%,30%,0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(n.x, n.y, r * 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `hsl(${hue},88%,72%)`; ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2); ctx.fill();

      if (n.lateP > 55 && match) {
        const p = 1 + Math.sin(ORG.t * 0.08 + n.pulse) * 0.18;
        ctx.strokeStyle = `rgba(251,113,133,${0.48 * n.lateP / 100})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(n.x, n.y, r * 1.9 * p, 0, Math.PI * 2); ctx.stroke();
      }
      if (ORG.hovered === n || (match && ORG.nodes.length <= 40)) {
        const shortName = n.name.replace(/^المعهد الوطني المتخصص في التكوين المهني\s*/g, "م.و.م ").replace(/^مركز التكوين المهني والتمهين\s*/g, "م.ت.م ");
        ctx.fillStyle = ORG.hovered === n ? "#f5d694" : "rgba(241,245,249,0.78)";
        ctx.font = ORG.hovered === n ? "800 11px Cairo, system-ui" : "600 9.5px Cairo, system-ui";
        ctx.fillText(shortName.slice(0, 22), n.x, n.y + r + 11);
      }
      ctx.restore();
      n.pulse += n.speed;
    });

    ORG.t++;
    RAF = requestAnimationFrame(drawFrame);
  }

  window.v91OpenOrganism = () => {
    ensureUI();
    build();
    renderHud();
    canvas.style.display = "block";
    hud.style.display = "flex";
    hint.style.display = "block";
    ORG.running = true;
    cancelAnimationFrame(RAF);
    drawFrame();
  };

  window.v91CloseOrganism = () => {
    ORG.running = false;
    cancelAnimationFrame(RAF);
    if (canvas) canvas.style.display = "none";
    if (hud) hud.style.display = "none";
    if (hint) hint.style.display = "none";
    if (card) card.style.display = "none";
  };

  window.v91OrganismVerdict = () => {
    const total = ORG.nodes.length;
    const avg = total ? Math.round(ORG.nodes.reduce((s, n) => s + n.h, 0) / total) : 0;
    const sick = ORG.nodes.filter(n => n.h < 40).length;
    const late = ORG.nodes.filter(n => n.lateP > 55).length;
    const txt = `تقرير نبض القطاع يا خالد: لدينا ${total} مؤسسة معتمدة، متوسط صحتها ${avg} بالمئة. توجد ${sick} مؤسسة في حالة حرجة و${late} مؤسسة يُحتمل تأخرها قريباً.`;
    if (typeof voiceEmpSay === "function") voiceEmpSay(txt, false);
    return txt;
  };

  window.addEventListener("resize", () => {
    if (!ORG.running || !canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    layoutTargets();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") window.v91CloseOrganism(); });

  setTimeout(() => {
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v91Hook) {
      window.__v91Hook = true;
      const orig = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (raw) {
        const cmd = String(raw || "");
        if (/كائن|عضوي|نبض|القطاع الحي|organism/.test(cmd)) {
          window.v91OpenOrganism();
          if (typeof voiceEmpSay === "function") setTimeout(() => window.v91OrganismVerdict(), 500);
          return;
        }
        return orig(cmd);
      };
    }
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v91BrainHook) {
      window.__v91BrainHook = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v91) {
          strip.dataset.v91 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('reports','v91OpenOrganism')" class="px-3 py-1.5 rounded-xl bg-gradient-to-l from-emerald-400/30 to-teal-600/25 border border-emerald-400/70 text-[10.5px] text-emerald-200 font-extrabold">🌌 القطاع الحي (V91)</button>`);
        }
      };
    }
  }, 1100);
})();
