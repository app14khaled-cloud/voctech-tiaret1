/* Gamma V94 — Neural Audit Engine (عقل القطاع — التدقيق العصبي الذكي)
   Learned from Khaled's draft & elevated for production:
   - Real 35 Tiaret institutions (POF7A excluded, zero fake demo data)
   - Unified instId/institutionId matching + Arabic normalization
   - Statistical z-score anomaly detection, systemic weakness, duplicates, empty centers,
     single-teacher specialty risk, and overload warnings
   - Animated golden neural core with blue synaptic scan ripples
   - Clicking any insight pulses the matching institution & reads it aloud via V82 TTS
   - Safe XSS escaping + responsive mobile layout + V90/V93 quick links */
(() => {
  "use strict";

  let overlay = null, cv = null, cx = null, RAF = 0;
  let W = 0, H = 0, DPR = 1, midX = 0, midY = 0;
  let nodes = [], bp = 0, thinking = false, running = false;
  let lastNow = 0;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const normAr = s => String(s ?? "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .toLowerCase().trim();
  const num = (...v) => { for (const x of v) { const n = Number(x); if (!isNaN(n)) return n; } return 0; };

  function readData() {
    const insts = (typeof state !== "undefined" && state && Array.isArray(state.institutions))
      ? state.institutions.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"))
      : [];
    const staff = (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
    return { institutions: insts, staff };
  }

  function instKeyOf(s) {
    return String(s.instId ?? s.institutionId ?? s.institution ?? s.inst ?? s.instCode ?? "");
  }
  function staffOf(inst, staff) {
    const id = String(inst.id ?? inst.code ?? "");
    return staff.filter(s => instKeyOf(s) === id);
  }

  function analyzeAll() {
    const { institutions, staff } = readData();
    const out = [];

    const hs = institutions.map(inst => {
      const own = staffOf(inst, staff);
      const req = own.reduce((a, s) => a + num(s.requiredHours, s.required_h, s.req), 0);
      const done = own.reduce((a, s) => a + num(s.completedHours, s.completed_h, s.done), 0);
      const ratio = req > 0 ? done / req : 0;
      return { inst, req, done, ratio, deficit: req - done, n: own.length };
    }).filter(s => s.n > 0);

    // 1. Z-score anomaly detection across active institutions
    if (hs.length >= 2) {
      const rs = hs.map(s => s.ratio);
      const m = rs.reduce((a, b) => a + b, 0) / rs.length;
      const sd = Math.sqrt(rs.reduce((a, b) => a + (b - m) ** 2, 0) / rs.length);
      const mp = (m * 100).toFixed(1);

      hs.forEach(s => {
        const z = sd > 0 ? (s.ratio - m) / sd : 0;
        const p = (s.ratio * 100).toFixed(1);
        if (z < -1.2) {
          out.push({
            type: "critical", icon: "🚨",
            instId: String(s.inst.id ?? s.inst.code ?? ""),
            title: `${s.inst.name || s.inst.code} — عجز حاد`,
            body: `نسبة الإنجاز ${p}% مقابل متوسط القطاع ${mp}% (${z.toFixed(2)}σ). العجز ${s.deficit} ساعة على ${s.n} أستاذ.`,
            action: "مراسلة عاجلة بخطة تغطية",
            confidence: Math.min(100, Math.round(Math.abs(z) * 40)),
            score: 92 + Math.abs(z) * 5
          });
        } else if (z > 1.2) {
          out.push({
            type: "good", icon: "💚",
            instId: String(s.inst.id ?? s.inst.code ?? ""),
            title: `${s.inst.name || s.inst.code} — أداء متميز`,
            body: `نسبة الإنجاز ${p}% (${z.toFixed(2)}σ أعلى من المتوسط). فائض محتمل قابل لإعادة التوزيع.`,
            action: "دراسة إعادة التوزيع",
            confidence: Math.min(100, Math.round(z * 40)),
            score: 60 + z * 5
          });
        }
      });

      const weak = hs.filter(s => s.ratio < 0.7);
      if (weak.length > hs.length / 3) {
        out.push({
          type: "warning", icon: "📉",
          title: "مؤشر ضعف هيكلي في القطاع",
          body: `${weak.length} من ${hs.length} مؤسسة نشطة دون 70% إنجاز (المتوسط ${mp}%). مؤشر عام يحتاج معالجة شاملة.`,
          action: "مراجعة التأطير والتوزيع",
          confidence: 85, score: 86
        });
      }
    }

    // 2. Duplicate teacher names (Arabic-normalized!)
    const nm = {};
    staff.forEach(s => {
      const k = normAr(s.name || "");
      if (!k) return;
      (nm[k] = nm[k] || []).push(s);
    });
    Object.values(nm).forEach(arr => {
      if (arr.length > 1) {
        const display = String(arr[0].name || "").trim();
        const places = arr.map(e => {
          const i = institutions.find(x => String(x.id ?? x.code ?? "") === instKeyOf(e));
          return i ? (i.name || i.code) : "غير محدد";
        });
        out.push({
          type: "warning", icon: "🔍",
          title: `اسم مكرر: ${display}`,
          body: `مسجّل ${arr.length} مرات في: ${places.join(" • ")}. تحقق من وجود تكرار أو نقل غير محدّث.`,
          action: "مراجعة السجلات",
          confidence: 95, score: 84
        });
      }
    });

    // 3. Empty institutions (0 teachers)
    institutions.forEach(inst => {
      const own = staffOf(inst, staff);
      if (!own.length) {
        out.push({
          type: "warning", icon: "👤",
          instId: String(inst.id ?? inst.code ?? ""),
          title: `${inst.name || inst.code} — بدون أساتذة مسجّلين`,
          body: "لم تُرسَل أو تُسجّل بيانات أساتذة لهذه المؤسسة بعد.",
          action: "إصدار رابط مؤقت (V88)",
          confidence: 90, score: 74
        });
      }
    });

    // 4. Single-point-of-failure specialties
    const sm = {};
    staff.forEach(s => {
      const k = normAr(s.specialty || "");
      if (k) (sm[k] = sm[k] || []).push(s);
    });
    if (staff.length > 5) {
      Object.values(sm).forEach(arr => {
        if (arr.length === 1) {
          const t = arr[0];
          const i = institutions.find(x => String(x.id ?? x.code ?? "") === instKeyOf(t));
          out.push({
            type: "info", icon: "⚠️",
            instId: i ? String(i.id ?? i.code ?? "") : "",
            title: `تخصص حرج: ${t.specialty}`,
            body: `يغطيه أستاذ واحد فقط (${t.name || "أستاذ"}) في ${i ? (i.name || i.code) : "مؤسسة غير محددة"}.`,
            action: "تأمين أستاذ بديل",
            confidence: 88, score: 66
          });
        }
      });
    }

    // 5. Overload warning (> 100 required hours per teacher)
    hs.forEach(s => {
      if (s.n > 0 && s.req / s.n > 100) {
        out.push({
          type: "info", icon: "📊",
          instId: String(s.inst.id ?? s.inst.code ?? ""),
          title: `${s.inst.name || s.inst.code} — عبء مرتفع للفرد`,
          body: `متوسط ${Math.round(s.req / s.n)} ساعة/أستاذ (${s.req} س على ${s.n} أستاذ).`,
          action: "فحص التوزيع البيداغوجي",
          confidence: 78, score: 58
        });
      }
    });

    out.sort((a, b) => b.score - a.score);
    return out;
  }

  function execQuery(rawQ) {
    const q = normAr(rawQ);
    if (!q) return null;
    const { institutions, staff } = readData();

    if (/عجز|ناقص|اكبر/.test(q)) {
      return institutions.map(inst => {
        const own = staffOf(inst, staff);
        const r = own.reduce((a, s) => a + num(s.requiredHours, s.required_h, s.req), 0);
        const d = own.reduce((a, s) => a + num(s.completedHours, s.completed_h, s.done), 0);
        return { inst, r, d, def: r - d };
      }).filter(x => x.def > 0).sort((a, b) => b.def - a.def).map(x => ({
        type: "critical", icon: "📉",
        instId: String(x.inst.id ?? x.inst.code ?? ""),
        title: x.inst.name || x.inst.code,
        body: `العجز: ${x.def} ساعة (${x.d} من ${x.r}).`,
        action: "مراسلة عاجلة", confidence: 95, score: 90
      }));
    }
    if (/فائض|زائد|متميز/.test(q)) {
      return institutions.map(inst => {
        const own = staffOf(inst, staff);
        const r = own.reduce((a, s) => a + num(s.requiredHours, s.required_h, s.req), 0);
        const d = own.reduce((a, s) => a + num(s.completedHours, s.completed_h, s.done), 0);
        return { inst, r, d, ratio: r > 0 ? d / r : 0 };
      }).filter(x => x.r > 0 && x.ratio >= 0.85).sort((a, b) => b.ratio - a.ratio).map(x => ({
        type: "good", icon: "💚",
        instId: String(x.inst.id ?? x.inst.code ?? ""),
        title: x.inst.name || x.inst.code,
        body: `نسبة الإنجاز ${Math.round(x.ratio * 100)}% (${x.d}/${x.r} س).`,
        action: "إمكانية دعم مؤسسات أخرى", confidence: 92, score: 75
      }));
    }
    if (/مكرر|تكرار/.test(q)) {
      return analyzeAll().filter(i => i.icon === "🔍");
    }
    if (/فارغ|بدون|متاخر|لم يرسل/.test(q)) {
      return analyzeAll().filter(i => i.icon === "👤");
    }
    if (/تخصص|حرج/.test(q)) {
      return analyzeAll().filter(i => i.icon === "⚠️");
    }
    if (/ملخص|احصاء|حاله|وضع/.test(q)) {
      return analyzeAll().slice(0, 10);
    }
    // Fallback text match
    return analyzeAll().filter(i => normAr(i.title + " " + i.body).includes(q));
  }

  function resize() {
    if (!cv || !cx) return;
    const r = cv.parentElement.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(200, r.width); H = Math.max(200, r.height);
    cv.width = W * DPR; cv.height = H * DPR;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    midX = W / 2; midY = H / 2;
    buildNodes();
  }

  function buildNodes() {
    const { institutions, staff } = readData();
    const list = institutions.length ? institutions : [];
    const N = list.length || 1;
    const maxR = Math.min(W, H) * 0.37;
    nodes = list.map((inst, i) => {
      const own = staffOf(inst, staff);
      const req = own.reduce((a, s) => a + num(s.requiredHours, s.required_h, s.req), 0);
      const done = own.reduce((a, s) => a + num(s.completedHours, s.completed_h, s.done), 0);
      const ratio = req > 0 ? Math.min(1, done / req) : 0;
      const ang = (i / N) * Math.PI * 2 - Math.PI / 2;
      const rad = N > 18 ? maxR * (i % 2 === 0 ? 1.0 : 0.70) : maxR;
      return {
        id: String(inst.id ?? inst.code ?? i),
        inst, ratio, req, done, staffCount: own.length,
        r: rad, x: midX + Math.cos(ang) * rad, y: midY + Math.sin(ang) * rad, p: 0
      };
    });
  }

  function render(now) {
    if (!running || !cx) return;
    const dt = Math.min(0.05, (now - (lastNow || now)) / 1000);
    lastNow = now;

    const g = cx.createRadialGradient(midX, midY, 0, midX, midY, Math.max(W, H) * 0.72);
    g.addColorStop(0, "rgba(229,184,105,0.06)");
    g.addColorStop(0.45, "rgba(10,15,26,0.25)");
    g.addColorStop(1, "#04070d");
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);

    cx.strokeStyle = "rgba(56,189,248,0.03)"; cx.lineWidth = 1;
    for (let x = 0; x < W; x += 40) { cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, H); cx.stroke(); }
    for (let y = 0; y < H; y += 40) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.stroke(); }

    nodes.forEach((n, i) => {
      n.p = Math.max(0, n.p - dt * 0.9);
      cx.strokeStyle = `rgba(229,184,105,${0.06 + n.p * 0.48})`;
      cx.lineWidth = n.p > 0.2 ? 1.5 : 0.8;
      cx.beginPath(); cx.moveTo(midX, midY); cx.lineTo(n.x, n.y); cx.stroke();
      const nx = nodes[(i + 1) % nodes.length];
      if (nx) {
        cx.strokeStyle = `rgba(229,184,105,${0.04 + n.p * 0.16})`;
        cx.lineWidth = 0.5;
        cx.beginPath(); cx.moveTo(n.x, n.y); cx.lineTo(nx.x, nx.y); cx.stroke();
      }
    });

    if (thinking) {
      bp += dt;
      const st = (bp * 1.45) % 1;
      nodes.forEach(n => {
        const sx = midX + (n.x - midX) * st;
        const sy = midY + (n.y - midY) * st;
        cx.fillStyle = "rgba(56,189,248,0.92)";
        cx.beginPath(); cx.arc(sx, sy, 2.1, 0, Math.PI * 2); cx.fill();
      });
    } else {
      bp *= 0.95;
    }

    // Golden Brain Core
    const bR = 38 + Math.sin(now * 0.0022) * 3 + Math.min(8, bp * 6);
    const gg = cx.createRadialGradient(midX, midY, 0, midX, midY, bR * 3.1);
    gg.addColorStop(0, `rgba(229,184,105,${thinking ? 0.36 : 0.22})`);
    gg.addColorStop(0.5, "rgba(229,184,105,0.08)");
    gg.addColorStop(1, "rgba(229,184,105,0)");
    cx.fillStyle = gg; cx.beginPath(); cx.arc(midX, midY, bR * 3.1, 0, Math.PI * 2); cx.fill();

    const bg = cx.createRadialGradient(midX - bR * 0.3, midY - bR * 0.3, 0, midX, midY, bR);
    bg.addColorStop(0, "#fff7d6"); bg.addColorStop(0.45, "#e5b869"); bg.addColorStop(1, "#6b4513");
    cx.fillStyle = bg; cx.beginPath(); cx.arc(midX, midY, bR, 0, Math.PI * 2); cx.fill();

    cx.strokeStyle = "rgba(4,7,13,0.45)"; cx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + now * 0.0005;
      cx.beginPath(); cx.arc(midX + Math.cos(a) * bR * 0.42, midY + Math.sin(a) * bR * 0.42, bR * 0.16, 0, Math.PI * 2); cx.stroke();
    }
    cx.fillStyle = "#04070d"; cx.font = "800 10.5px Cairo, system-ui"; cx.textAlign = "center"; cx.textBaseline = "middle";
    cx.fillText("عقل غاما", midX, midY);

    if (thinking) {
      for (let i = 0; i < 3; i++) {
        const rr = bR + (bp * 45 + i * 24) % 85;
        cx.strokeStyle = `rgba(56,189,248,${Math.max(0, 1 - (rr - bR) / 85) * 0.62})`;
        cx.lineWidth = 1.2;
        cx.beginPath(); cx.arc(midX, midY, rr, 0, Math.PI * 2); cx.stroke();
      }
    }

    nodes.forEach(n => {
      const col = n.staffCount === 0 ? "#64748b" : n.ratio >= 0.7 ? "#34d399" : n.ratio >= 0.4 ? "#f59e0b" : "#fb7185";
      const nR = 6 + n.p * 5;
      const ng = cx.createRadialGradient(n.x, n.y, 0, n.x, n.y, nR * 3.2);
      ng.addColorStop(0, col + "88"); ng.addColorStop(1, col + "00");
      cx.fillStyle = ng; cx.beginPath(); cx.arc(n.x, n.y, nR * 3.2, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = col; cx.beginPath(); cx.arc(n.x, n.y, nR, 0, Math.PI * 2); cx.fill();
      if (n.p > 0.25) {
        cx.font = "800 10px Cairo, system-ui"; cx.fillStyle = "#f5d694"; cx.textAlign = "center";
        cx.fillText(String(n.inst.name || n.inst.code).slice(0, 20), n.x, n.y + nR + 14);
      }
    });

    RAF = requestAnimationFrame(render);
  }

  function renderInsights(ins) {
    const cnt = document.getElementById("v94-cnt");
    const list = document.getElementById("v94-list");
    if (cnt) cnt.textContent = ins.length;
    if (!list) return;
    if (!ins.length) {
      list.innerHTML = `<div style="padding:20px;text-align:center;color:#94a3b8;font-size:11.5px">لا توجد استنتاجات مطابقة — اضغط «⟳ حلّل».</div>`;
      return;
    }
    list.innerHTML = ins.map((i, idx) => {
      const borderCol = i.type === "critical" ? "#fb7185" : i.type === "warning" ? "#f59e0b" : i.type === "good" ? "#34d399" : "#38bdf8";
      return `
        <div data-idx="${idx}" class="v94-ins" style="background:rgba(12,19,34,0.88);border:1px solid rgba(255,255,255,0.09);border-right:3px solid ${borderCol};border-radius:12px;padding:11px;cursor:pointer">
          <div style="display:flex;align-items:center;gap:7px;margin-bottom:5px">
            <span style="font-size:15px">${i.icon || "💡"}</span>
            <span style="font-size:12px;font-weight:800;color:#f8fafc;flex:1">${esc(i.title)}</span>
          </div>
          <div style="font-size:11px;color:#cbd5e1;line-height:1.55;margin-bottom:7px">${esc(i.body)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px">
            <span style="color:#94a3b8">ثقة ${i.confidence || 0}% <span style="display:inline-block;width:44px;height:4px;background:#1a2333;border-radius:3px;vertical-align:middle;margin-right:4px;overflow:hidden"><i style="display:block;height:100%;width:${i.confidence || 0}%;background:#e5b869"></i></span></span>
            <span style="color:#f5d694;font-weight:700">${esc(i.action || "")}</span>
          </div>
        </div>
      `;
    }).join("");

    list.querySelectorAll(".v94-ins").forEach(el => {
      el.onclick = () => {
        const item = ins[Number(el.dataset.idx)];
        if (!item) return;
        const found = nodes.find(n => (item.instId && n.id === item.instId) || (item.title && item.title.includes(n.inst.name || "")));
        if (found) found.p = 1.4;
        if (typeof voiceEmpSay === "function") voiceEmpSay(`${item.title}. ${item.body}`, false);
      };
    });
  }

  window.v94RunAnalysis = () => {
    if (thinking) return;
    thinking = true;
    const tk = document.getElementById("v94-think");
    if (tk) tk.style.display = "flex";
    let c = 0;
    const iv = setInterval(() => {
      nodes.forEach(n => { n.p = Math.max(n.p, Math.random() * 0.55); });
      if (++c > 7) clearInterval(iv);
    }, 150);
    setTimeout(() => {
      clearInterval(iv);
      const ins = analyzeAll();
      renderInsights(ins);
      thinking = false;
      if (tk) tk.style.display = "none";
      ins.forEach(i => {
        const f = nodes.find(n => i.instId && n.id === i.instId);
        if (f) f.p = 1.0;
      });
    }, 1250);
  };

  window.v94HandleQ = () => {
    const inp = document.getElementById("v94-q");
    const q = (inp?.value || "").trim();
    if (!q) return;
    const res = execQuery(q);
    if (res && res.length) {
      renderInsights(res);
    } else {
      renderInsights([{ type: "info", icon: "🤔", title: "لم أجد تطابقاً مباشراً", body: "جرّب كلمات مثل: أكبر عجز، فائض، مكرر، فارغ، تخصص، ملخص.", action: "", confidence: 100 }]);
    }
    if (inp) inp.value = "";
  };

  function ensureUI() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.id = "v94-audit-overlay";
    overlay.setAttribute("dir", "rtl");
    overlay.style.cssText = "position:fixed;inset:0;z-index:10295;display:none;flex-direction:column;background:#04070d;color:#f1f5f9;font-family:Cairo,system-ui,sans-serif;overflow:hidden";
    overlay.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #1a2333;background:rgba(4,7,13,0.96);flex-wrap:wrap;gap:8px">
        <div>
          <div style="font-size:13.5px;font-weight:800;color:#f5d694">🧠 عقل القطاع — التدقيق العصبي (V94)</div>
          <div style="font-size:10px;color:#94a3b8">تحليل إحصائي (Z-Score) • كشف التكرار والعجز والتخصصات الحرجة</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" onclick="v94RunAnalysis()" style="background:rgba(229,184,105,0.16);border:1px solid rgba(229,184,105,0.5);color:#f5d694;padding:6px 11px;border-radius:9px;font-size:11px;font-weight:700;cursor:pointer">⟳ حلّل</button>
          ${typeof window.v92OpenEcg === "function" ? `<button type="button" onclick="v94CloseAudit();v92OpenEcg()" style="background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.45);color:#bae6fd;padding:6px 11px;border-radius:9px;font-size:11px;font-weight:700;cursor:pointer">💓 النبض</button>` : ""}
          ${typeof window.openV90OmegaSuite === "function" ? `<button type="button" onclick="v94CloseAudit();openV90OmegaSuite()" style="background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.45);color:#a7f3d0;padding:6px 11px;border-radius:9px;font-size:11px;font-weight:700;cursor:pointer">👑 قانوني</button>` : ""}
          <button type="button" onclick="v94CloseAudit()" style="background:rgba(244,63,94,0.22);border:1px solid rgba(251,113,133,0.5);color:#fecdd3;padding:6px 11px;border-radius:9px;font-size:11px;font-weight:800;cursor:pointer">✕ إغلاق</button>
        </div>
      </div>
      <div style="flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));overflow:hidden;min-height:0">
        <div style="position:relative;min-height:240px;overflow:hidden">
          <canvas id="v94-cv" style="display:block;width:100%;height:100%"></canvas>
          <div id="v94-think" style="position:absolute;bottom:14px;left:50%;transform:translateX(-50%);background:rgba(4,7,13,0.92);border:1px solid rgba(229,184,105,0.5);padding:6px 16px;border-radius:999px;font-size:11px;color:#f5d694;font-weight:700;display:none;align-items:center;gap:6px">⏳ جارٍ تحليل القطاع عصبياً…</div>
        </div>
        <div style="background:#080d17;border-right:1px solid #1a2333;display:flex;flex-direction:column;overflow:hidden;min-height:0">
          <div style="padding:10px 14px;border-bottom:1px solid #1a2333;display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:12px;font-weight:800;color:#f5d694">الاستنتاجات المكتشفة</span>
            <span id="v94-cnt" style="font-size:10.5px;background:rgba(229,184,105,0.16);border:1px solid rgba(229,184,105,0.4);padding:2px 9px;border-radius:999px;color:#f5d694;font-weight:800">0</span>
          </div>
          <div id="v94-list" style="flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:8px"></div>
          <div style="border-top:1px solid #1a2333;padding:9px;display:flex;gap:6px;background:#050810">
            <input id="v94-q" onkeydown="if(event.key==='Enter')v94HandleQ()" placeholder="اسأل: أكبر عجز / فائض / مكرر / فارغ / تخصص / ملخص" style="flex:1;background:#0c1322;border:1px solid rgba(229,184,105,0.3);color:#f8fafc;padding:9px 12px;border-radius:10px;font-size:11.5px;font-family:inherit" />
            <button type="button" onclick="v94HandleQ()" style="background:#e5b869;border:none;color:#060911;padding:0 15px;border-radius:10px;font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit">اسأل</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    cv = document.getElementById("v94-cv");
    cx = cv.getContext("2d");
  }

  window.v94OpenAudit = () => {
    ensureUI();
    overlay.style.display = "flex";
    running = true;
    resize();
    lastNow = performance.now();
    cancelAnimationFrame(RAF);
    RAF = requestAnimationFrame(render);
    setTimeout(window.v94RunAnalysis, 300);
  };
  window.v94CloseAudit = () => {
    running = false;
    cancelAnimationFrame(RAF);
    if (overlay) overlay.style.display = "none";
  };

  window.addEventListener("resize", () => { if (running) resize(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") window.v94CloseAudit(); });

  setTimeout(() => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v94BrainHook) {
      window.__v94BrainHook = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v94) {
          strip.dataset.v94 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('reports','v94OpenAudit')" class="px-3 py-1.5 rounded-xl bg-gradient-to-l from-amber-500/25 to-sky-500/20 border border-[#e5b869]/70 text-[10.5px] text-[#f5d694] font-extrabold">🧠 عقل القطاع (V94)</button>`);
        }
      };
    }
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v94VoiceHook) {
      window.__v94VoiceHook = true;
      const orig = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (raw) {
        if (/عقل القطاع|تدقيق عصبي|تحليل ذكي|neural audit|استنتاجات/.test(String(raw || ""))) {
          window.v94OpenAudit();
          if (typeof voiceEmpSay === "function") voiceEmpSay("فتحتُ لك عقل القطاع للتدقيق العصبي يا خالد.", false);
          return;
        }
        return orig(raw);
      };
    }
  }, 1200);
})();
