/* Gamma V133 Core — يُحمَّل أولاً (قبل سكربت التطبيق). أربع وظائف:
   1) منسّق الصوت: كلام واحد في كل مرة، منع التكرار بين المحركات، وإيقاف الميكروفون أثناء كلام المساعد (يمنع سماعه لنفسه).
   2) محلّل الأسماء: «حمداني عدة» تُفهم اسم شخص قبل أي نية أخرى، مع تسامح في الهمزات والياء والتاء وترتيب الاسم.
   3) درع البيانات: تحييد HTML/JS المخزَّن في بيانات الأساتذة والمؤسسات (XSS مخزَّن من بوابات المؤسسات أو Excel).
   4) تحصين fetch: نقل مفتاح Gemini من عنوان URL إلى ترويسة. */
(() => {
  "use strict";
  const safe = fn => { try { return fn(); } catch (e) { console.warn("[v131]", e); } };
  const nz = t => String(t || "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const sim = (a, b) => { const A = new Set(a.split(" ")), B = new Set(b.split(" ")); let i = 0; A.forEach(x => B.has(x) && i++); return i / Math.max(1, Math.min(A.size, B.size)); };

  // ============ 1) منسّق الصوت ============
  let busy = false, cur = null, pend = [], batchId = 0, batchTimer = null, recent = [];
  const pendingStarts = new Set(), active = new Set();
  const hushMic = () => active.forEach(r => safe(() => r.abort()));
  const release = () => setTimeout(() => { if (busy) return; [...pendingStarts].forEach(r => { pendingStarts.delete(r); safe(() => r.__start()); }); }, 350);
  const P = window.SpeechSynthesis && window.SpeechSynthesis.prototype;
  if (P && P.speak) {
    const oSpeak = P.speak, oCancel = P.cancel;
    const play = (ss, u, b) => {
      busy = true; cur = u; hushMic(); let done = false;
      const fin = () => { if (done) return; done = true; clearTimeout(wd); if (cur !== u) return; cur = null; const n = pend.shift(); if (n) play(ss, n.u, n.b); else { busy = false; release(); } };
      const wd = setTimeout(fin, Math.max(5000, String(u.text || "").length * 110 + 3000)); // مؤقت أمان إن لم يصل حدث end
      u.addEventListener("end", fin); u.addEventListener("error", fin); oSpeak.call(ss, u);
    };
    P.speak = function (u) {
      if (!batchTimer) { batchId++; batchTimer = setTimeout(() => { batchTimer = null; }, 0); }
      const b = batchId, t = nz(u && u.text), now = Date.now();
      recent = recent.filter(r => now - r.at < 8000);
      if (t && recent.some(r => (r.b !== b ? sim(t, r.t) >= 0.8 : r.t === t && t.length > 8))) return; // محرك آخر يكرر الجواب نفسه (حتى في اللحظة نفسها): نتجاهله
      recent.push({ t, at: now, b });
      if (busy) { if (pend.length && pend[pend.length - 1].b !== b) pend = []; pend.push({ u, b }); return; } // أحدث دفعة فقط تنتظر
      play(this, u, b);
    };
    P.cancel = function () { pend = []; busy = false; cur = null; oCancel.call(this); release(); };
  }
  const SRN = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SRN) {
    const W = function () {
      const r = new SRN(), os = r.start.bind(r), oa = r.abort.bind(r), ost = r.stop.bind(r), drop = () => active.delete(r);
      r.__start = () => { active.forEach(o => { if (o !== r) safe(() => o.abort()); }); active.add(r); os(); }; // ميكروفون واحد فقط
      r.start = () => { if (busy) { pendingStarts.add(r); return; } r.__start(); };                              // لا استماع أثناء كلام المساعد
      r.abort = () => { pendingStarts.delete(r); drop(); return oa(); };
      r.stop = () => { pendingStarts.delete(r); return ost(); };
      r.addEventListener("end", drop); r.addEventListener("error", drop);
      return r;
    };
    W.prototype = SRN.prototype; window.SpeechRecognition = W; window.webkitSpeechRecognition = W;
  }

  // ============ 2) محلّل الأسماء ============
  const W_ = s => nz(s).split(" ").filter(Boolean).map(w => w.replace(/^(وال|بال|لل|ال)(?=.{3})/, ""));
  const STOP = new Set(W_("ابحث عن دور فتش وين راه اين اعطني معلومات من هو هي يا لي قل اذكر معلومه ما ماذا الاستاذ استاذ الاستاذه استاذه السيد السيده المعلم عامل الموظف موظف هل يعمل يشتغل وضعيه حول بخصوص عند الى في اخبرني عرفني").map(w => w));
  const PART = new Set(["بن", "ابن", "بنت", "ولد", "ام", "ابو"]);
  const ACTION = new Set(W_("مؤسسه مؤسسات نقص ساعه ساعات مكرر تكرار ارشيف مراسله تقرير موجز كم عدد اساتذه عمال موظفين صباح اخبار مزامنه تصدير استيراد اعدادات").map(w => w));
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  const near = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && Math.abs(a.length - b.length) <= 1 && lev(a, b) <= 1);
  const instOf = s => s.institution || (typeof getInstName === "function" ? safe(() => getInstName(s.instId)) : "") || "غير محددة";
  function resolve(text) {
    const st = (typeof state !== "undefined" && state && state.staff) || [];
    const Q = W_(nz(text).replace(/^(?:ابحث|بحث|دور|فتش) (?:علي|عن) /, "")).filter(w => !STOP.has(w) && !PART.has(w)); // «على» تُطبَّع إلى «علي» (اسم شائع): لا تُحذف إلا كحرف جر في بداية الأمر
    if (!st.length || !Q.length || Q.length > 4 || Q.some(w => ACTION.has(w))) return null;
    const hits = [];
    st.forEach(s => {
      const N = W_([s.name, s.firstName, s.lastName, s.nom, s.prenom].filter(Boolean).join(" ")).filter(w => !PART.has(w)); if (!N.length) return;
      let ex = 0, fz = 0; for (const q of Q) { if (N.includes(q)) ex++; else if (N.some(n => near(q, n))) fz++; else return; }
      hits.push({ s, sc: ex * 2 + fz });
    });
    if (!hits.length || (Q.length === 1 && (Q[0].length < 4 || hits.length > 6))) return null;
    const top = Math.max(...hits.map(h => h.sc)), best = hits.filter(h => h.sc === top);
    if (best.length > 1) return `وجدتُ ${best.length} أشخاص بهذا الاسم: ${best.slice(0, 4).map(h => `${h.s.name} (${instOf(h.s)})`).join("، ")}${best.length > 4 ? "…" : ""}. حدّد المؤسسة لأجيبك بدقة.`;
    const s = best[0].s, req = Number(s.requiredHours) || 0, done = Number(s.completedHours) || 0, pct = req ? Math.round(Math.min(1, done / req) * 100) : null;
    return `${s.name}، يعمل في ${instOf(s)}${s.role ? "، الصفة " + s.role : ""}${s.specialty ? "، التخصص " + s.specialty : ""}${s.adminStatus ? "، الوضعية " + s.adminStatus : ""}. الحجم الساعي: أنجز ${done} من ${req} ساعة${pct != null ? ` (${pct}%)` : ""}${req > done ? `، والعجز ${req - done} ساعة` : ""}.`;
  }
  function hook() {
    const w = window;
    if (typeof w.handleVoiceEmployeeCommand === "function" && !w.handleVoiceEmployeeCommand.__v131) {
      const o = w.handleVoiceEmployeeCommand;
      w.handleVoiceEmployeeCommand = function (c) { const r = safe(() => resolve(c)); if (r && typeof w.voiceEmpSay === "function") { w.voiceEmpSay(r, false); return; } return o.apply(this, arguments); };
      w.handleVoiceEmployeeCommand.__v131 = 1;
    }
    if (typeof w.buildAssistantReply === "function" && !w.buildAssistantReply.__v131) {
      const o = w.buildAssistantReply;
      w.buildAssistantReply = async function (q) { const r = safe(() => resolve(q)); return r || o.apply(this, arguments); };
      w.buildAssistantReply.__v131 = 1;
    }
    ["saveState", "renderAll"].forEach(n => { if (typeof w[n] === "function" && !w[n].__v131) { const o = w[n]; w[n] = function () { safe(shield); return o.apply(this, arguments); }; w[n].__v131 = 1; } });
  }

  // ============ 3) درع البيانات (XSS مخزَّن) ============
  const BAD = /[<>]|javascript:|\bon\w+\s*=/i;
  const clean = v => v.replace(/</g, "＜").replace(/>/g, "＞").replace(/javascript:/gi, "javascript：").replace(/\b(on\w+)\s*=/gi, "$1＝");
  const walk = (o, d) => { let n = 0; if (d > 3 || !o || typeof o !== "object") return 0; for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === "string") { if (BAD.test(v)) { o[k] = clean(v); n++; } } else if (v && typeof v === "object") n += walk(v, d + 1); } return n; };
  let told = false;
  function shield() {
    const st = typeof state !== "undefined" ? state : null; if (!st) return 0; let n = 0;
    ["staff", "institutions"].forEach(k => { if (Array.isArray(st[k])) st[k].forEach(r => { n += walk(r, 0); }); });
    if (n && !told) { told = true; safe(() => typeof showToast === "function" && showToast(`🛡 تم تحييد ${n} قيمة مشبوهة (HTML/JS) في بيانات الأساتذة أو المؤسسات`)); safe(() => typeof addLog === "function" && addLog(`درع البيانات: تحييد ${n} قيمة مشبوهة`)); }
    return n;
  }

  // ============ 4) تحصين fetch: مفتاح Gemini في الترويسة لا في العنوان ============
  const oFetch = window.fetch;
  if (oFetch) window.fetch = function (input, init) {
    try {
      const u = typeof input === "string" ? input : "";
      if (u.includes("generativelanguage.googleapis.com") && /[?&]key=/.test(u)) {
        const url = new URL(u), key = url.searchParams.get("key"); url.searchParams.delete("key");
        const h = new Headers((init && init.headers) || {}); h.set("x-goog-api-key", key);
        init = Object.assign({}, init, { headers: h }); input = url.toString();
      }
    } catch (_) {}
    return oFetch.call(this, input, init);
  };

  addEventListener("load", () => { hook(); setTimeout(hook, 1500); setTimeout(() => safe(shield), 2500); });
  window.__v131 = { resolve, shield, nz, hook, state: () => ({ busy, pending: pend.length, activeMics: active.size, waitingMics: pendingStarts.size }) };
})();
