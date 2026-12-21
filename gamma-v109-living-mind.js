/* Gamma V109 — Living Mind Fusion (ضمير × غاما في عقل واحد)
 * Merges the 4-layer memory, 6 personas, emotion detection, honesty ("لا أعلم"),
 * and proactive alert summary from «ضمير» directly into real «غاما» — ZERO fake demo data.
 * Connected directly to:
 *  - Real Tiaret institutions & staff (state.institutions / state.staff)
 *  - Real Feb 2027 catalog (data/rnfc_takwin_catalog.json — 183 Tiaret / 678 national)
 *  - Real verified legal index (data/laws_db.json — 11 official JORADP / MVET records)
 */
(() => {
  "use strict";
  if (window.__v109LivingLoaded) return;
  window.__v109LivingLoaded = true;

  const isPortal = () => /(?:^|[?&])portal=/.test(location.search || "");
  const MEM_KEY = "gamma_v109_memory";
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const normAr = (s) =>
    String(s ?? "")
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[إأآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .toLowerCase()
      .trim();

  // ═══ 4 Memory Layers ═══
  let MEM = {
    working: [],   // last 12 turns
    episodic: [],  // key events / actions / persona changes
    semantic: [],  // user-pinned facts & preferences
    emotional: [], // mood timeline
    persona: "zamil",
  };
  const loadMem = () => {
    try {
      const m = JSON.parse(localStorage.getItem(MEM_KEY) || "null");
      if (m && typeof m === "object") MEM = { ...MEM, ...m };
    } catch (_) {}
  };
  const saveMem = () => {
    try { localStorage.setItem(MEM_KEY, JSON.stringify(MEM)); } catch (_) {}
  };
  loadMem();

  // ═══ Verified Laws DB (11 official records) ═══
  let LAWS_DB = [];
  fetch("./data/laws_db.json?v=109")
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && Array.isArray(d.documents)) {
        LAWS_DB = d.documents;
        window.__v109LawsDb = LAWS_DB;
      }
    })
    .catch(() => {});

  // ═══ 6 Personas (pure Modern Standard Arabic) ═══
  const PERSONAS = {
    wazir: {
      name: "الوزير", emoji: "👔",
      desc: "رسمي، صارم، صياغات إدارية دقيقة",
      greet: "أهلاً بك يا خالد. تفضّل بطلبك الرسمي.",
      unknown: "لا تتوفر لديّ معطيات موثّقة حول هذا الطلب. أرجو تزويدي بالمرجع أو الوثيقة.",
    },
    moftish: {
      name: "المفتش", emoji: "🔍",
      desc: "مدقّق، يبحث عن التناقضات والأدلة",
      greet: "وضع التدقيق جاهز يا خالد. ما الملف أو التناقض الذي نفحصه؟",
      unknown: "لا يوجد دليل موثّق في القاعدة الحالية. لا يمكن الجزم دون نص أو رقم.",
    },
    zamil: {
      name: "الزميل", emoji: "🤝",
      desc: "ودود، مختصر، مباشر بدون إطالة",
      greet: "أهلاً خالد، أنا جاهز. اسألني مباشرةً.",
      unknown: "لا أعلم الإجابة الدقيقة من البيانات الموثّقة لديّ. وضّح اسم المؤسسة أو التخصص أو المرجع القانوني.",
    },
    mohami: {
      name: "المحامي", emoji: "⚖️",
      desc: "مناظر يطرح أسئلة نقدية لاختبار قراراتك",
      greet: "جاهز لمناقشة القرار يا خالد. ما الحجة التي تريد اختبارها؟",
      unknown: "لا يوجد سند قانوني موثّق في فهرس القوانين الحالي يؤكد ذلك.",
    },
    moarikh: {
      name: "المؤرخ", emoji: "📜",
      desc: "يربط الحاضر بالذاكرة العرضية وسجل الأحداث",
      greet: "السجل حاضر يا خالد. ماذا تريد أن نسترجع من الجلسات السابقة؟",
      unknown: "لم يُسجّل هذا الحدث في الذاكرة العرضية بعد.",
    },
    motanabi: {
      name: "المتنبئ", emoji: "🔮",
      desc: "يتحدث بالأرقام والنسب والتوقعات",
      greet: "جاهز لتحليل المؤشرات يا خالد. أي قطاع أو نسبة نراجع؟",
      unknown: "لا تكفي البيانات المسجّلة لبناء توقّع موثوق.",
    },
  };

  // ═══ Emotion Detection ═══
  function detectEmotion(text) {
    const t = normAr(text);
    const rules = [
      { type: "غضب", score: -0.9, words: ["كارثه", "غير مقبول", "غضب", "مستحيل", "سيئ", "فاشل", "ماهذا", "مش معقول", "زعلان"] },
      { type: "إرهاق", score: -0.6, words: ["تعبان", "مرهق", "متعب", "قلق", "مشكله", "مشاكل", "ضغط", "لا يمكنني"] },
      { type: "استعجال", score: -0.4, words: ["عاجل", "فورا", "بسرعه", "ضروري", "الان", "مستعجل"] },
      { type: "رضا", score: 0.8, words: ["شكرا", "ممتاز", "رائع", "جميل", "بارك الله", "يعطيك العافيه", "احسنت"] },
    ];
    for (const r of rules) {
      if (r.words.some((w) => t.includes(normAr(w)))) return { type: r.type, score: r.score };
    }
    if ((String(text).match(/!/g) || []).length >= 2) return { type: "استعجال", score: -0.4 };
    return { type: "محايد", score: 0 };
  }

  function searchLaws(rawQ) {
    const q = normAr(rawQ);
    if (!LAWS_DB.length) return null;
    if (!/(قانون|قوانين|مرسوم|مراسيم|جريده|جرائد|قرار|تشريع|تمهين|تنظيم داخلي|اسلاك|تكوين متواصل|خاصه|مخطط توجيهي|joradp)/.test(q)) {
      return null;
    }
    const tokens = q.split(/\s+/).filter((w) => w.length >= 2 && !/^(ما|هي|هو|في|من|عن|كل|كلها|اعطني|قائمه|قوانين|مرسوم|مراسيم|جريده|جرائد|رسميه|التكوين|المهني)$/.test(w));
    const matches = tokens.length
      ? LAWS_DB.filter((d) => {
          const hay = normAr(`${d.ref} ${d.type} ${d.title} ${(d.keywords || []).join(" ")} ${d.year}`);
          return tokens.some((t) => hay.includes(t));
        })
      : LAWS_DB;
    const list = matches.length ? matches : LAWS_DB;
    return (
      `النصوص القانونية والتنظيمية الموثّقة (${list.length} من أصل ${LAWS_DB.length}):\n` +
      list.slice(0, 8).map((d) => `• ${d.ref} (${d.year}) — ${d.title} [${d.status}]`).join("\n")
    );
  }

  // ═══ Proactive Alerts (real data only — NO auto-speaking) ═══
  function buildProactiveAlerts() {
    const alerts = [];
    const insts = (typeof state !== "undefined" && state && Array.isArray(state.institutions))
      ? state.institutions.filter((i) => !String(i.code || i.id || "").toUpperCase().includes("POF7A"))
      : [];
    const staff = (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
    const emptyCount = insts.filter((i) => !staff.some((s) => String(s.instId || s.institutionId || "") === String(i.id || i.code || ""))).length;
    if (insts.length && emptyCount > 0) {
      alerts.push(`${emptyCount} مؤسسة بدون أساتذة مسجّلين محلياً حالياً.`);
    }
    const cat = window.__v104Catalog;
    if (cat && cat.meta) {
      alerts.push(`عروض دورة فيفري 2027 جاهزة: ${cat.meta.tiaretTotalOffers} عرضاً لتيارت و${cat.meta.nationalTotalOffers} عرضاً وطنياً.`);
    }
    if (LAWS_DB.length) {
      alerts.push(`فهرس القوانين الرسمية محدّث: ${LAWS_DB.length} مرجعاً موثّقاً من JORADP ووزارة التكوين.`);
    }
    return alerts;
  }

  function think(rawText) {
    const text = String(rawText || "").trim();
    if (!text) return null;
    const emotion = detectEmotion(text);
    MEM.working.push({ role: "user", text, at: Date.now() });
    if (MEM.working.length > 12) MEM.working.shift();
    if (emotion.type !== "محايد") {
      MEM.emotional.push({ type: emotion.type, text: text.slice(0, 60), at: Date.now() });
      if (MEM.emotional.length > 30) MEM.emotional.shift();
    }

    const p = PERSONAS[MEM.persona] || PERSONAS.zamil;
    let core = "";
    let source = "عقل غاما";

    // 1. Laws & Official Gazette (11 verified records)
    const lawAns = searchLaws(text);
    if (lawAns) {
      core = lawAns;
      source = "فهرس JORADP";
    } else if (/^(سلام|اهلا|مرحبا|صباح|مساء)/.test(normAr(text))) {
      core = p.greet;
      source = "ترحيب";
    } else if (/(تذكر|ذاكره|احداث|ماذا حدث)/.test(normAr(text))) {
      core = MEM.episodic.length
        ? "آخر الأحداث المسجّلة:\n" + MEM.episodic.slice(0, 5).map((e) => `• ${e.text}`).join("\n")
        : "الذاكرة العرضية فارغة حالياً.";
      source = "الذاكرة العرضية";
    } else if (typeof window.v95SovereignAnswer === "function") {
      const ans = window.v95SovereignAnswer(text);
      if (ans && !/^لم أجد نتيجة مطابقة/.test(ans)) {
        core = ans;
        source = "كتالوج فيفري 2027 / بيانات تيارت";
      } else {
        core = p.unknown;
        source = "قاعدة الصدق";
      }
    } else {
      core = p.unknown;
      source = "قاعدة الصدق";
    }

    // Tone & emotional empathy wrapper
    if (emotion.type === "غضب" || emotion.type === "إرهاق") {
      core = `أفهم انزعاجك يا خالد — سأعطيك الجواب المباشر دون إطالة:\n${core}`;
    } else if (MEM.persona === "mohami" && source !== "ترحيب") {
      core = `${core}\n⚖️ سؤال اختبار للقرار: هل تحقّقت من السند القانوني والأثر المالي قبل التنفيذ؟`;
    } else if (MEM.persona === "moftish" && source !== "ترحيب") {
      core = `${core}\n🔍 تحقّق: تأكّد من مطابقة هذه المعطيات مع السجل الرسمي للمؤسسة.`;
    }

    MEM.working.push({ role: "bot", text: core.slice(0, 300), at: Date.now() });
    if (MEM.working.length > 12) MEM.working.shift();
    MEM.episodic.unshift({ text: `سؤال (${p.name}): ${text.slice(0, 48)}`, at: Date.now() });
    if (MEM.episodic.length > 60) MEM.episodic.length = 60;
    saveMem();

    return { text: core, persona: p, emotion: emotion.type, source };
  }

  window.v109SetPersona = (id) => {
    if (!PERSONAS[id]) return;
    MEM.persona = id;
    MEM.episodic.unshift({ text: `تغيير الشخصية إلى: ${PERSONAS[id].name}`, at: Date.now() });
    saveMem();
    const lbl = document.getElementById("v109-persona-lbl");
    if (lbl) lbl.textContent = `${PERSONAS[id].emoji} ${PERSONAS[id].name}`;
    document.querySelectorAll("[data-v109-p]").forEach((el) => {
      const on = el.getAttribute("data-v109-p") === id;
      el.className = on
        ? "px-2.5 py-1 rounded-xl bg-[#e5b869] text-[#060911] font-extrabold text-[10.5px] whitespace-nowrap"
        : "px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-bold text-[10.5px] whitespace-nowrap";
    });
  };

  window.v109AppendChat = (role, text, meta) => {
    const box = document.getElementById("v109-chat");
    if (!box) return;
    const div = document.createElement("div");
    div.className = role === "user"
      ? "self-start max-w-[85%] p-2.5 px-3 rounded-2xl bg-[#e5b869] text-[#060911] text-[12px] font-bold whitespace-pre-line"
      : "self-end max-w-[88%] p-2.5 px-3 rounded-2xl bg-white/[0.06] border border-white/10 text-slate-100 text-[12px] leading-relaxed whitespace-pre-line";
    div.innerHTML = esc(text) + (meta ? `<div class="mt-1.5 pt-1 border-t border-white/10 text-[10px] text-slate-400">🎭 ${esc(meta.persona.name)} · ❤️ ${esc(meta.emotion)} · 🧠 ${esc(meta.source)}</div>` : "");
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  };

  window.v109Send = () => {
    const inp = document.getElementById("v109-input");
    if (!inp) return;
    const q = inp.value.trim();
    if (!q) return;
    inp.value = "";
    window.v109AppendChat("user", q);
    const res = think(q);
    if (res) window.v109AppendChat("bot", res.text, res);
  };

  window.v109Quick = (q) => {
    const inp = document.getElementById("v109-input");
    if (!inp) return;
    inp.value = q;
    window.v109Send();
  };

  window.v109ShowMemory = () => {
    const box = document.getElementById("v109-chat");
    if (!box) return;
    const txt =
      `ملخّص الذاكرة الحيّة (4 طبقات):\n` +
      `• اللحظية (Working): ${MEM.working.length} رسالة\n` +
      `• العرضية (Episodic): ${MEM.episodic.length} حدثاً\n` +
      `• الدلالية (Semantic): ${LAWS_DB.length} نصاً قانونياً + ${(window.__v104Catalog?.meta?.tiaretTotalOffers || 0)} عرضاً لتيارت + ${(window.__v104Catalog?.meta?.nationalSpecialties || 0)} تخصصاً وطنياً\n` +
      `• العاطفية (Emotional): ${MEM.emotional.length} تسجيلاً`;
    window.v109AppendChat("bot", txt, { persona: PERSONAS[MEM.persona] || PERSONAS.zamil, emotion: "محايد", source: "الذاكرة" });
  };

  window.v109ShowLaws = () => {
    const q = document.getElementById("v109-input");
    if (q) { q.value = "قائمة جميع القوانين والمراسيم الرسمية"; window.v109Send(); }
  };

  window.v109ClearMemory = () => {
    if (!confirm("مسح سجل الذاكرة اللحظية والعرضية والعاطفية؟")) return;
    MEM = { working: [], episodic: [], semantic: [], emotional: [], persona: MEM.persona };
    saveMem();
    const box = document.getElementById("v109-chat");
    if (box) box.innerHTML = "";
    window.v109AppendChat("bot", "تم مسح الذاكرة والبدء من جديد يا خالد.");
  };

  window.openV109GammaMindModal = () => {
    if (isPortal()) return;
    let m = document.getElementById("v109-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v109-modal";
      m.className = "fixed inset-0 z-[9997] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4";
      m.onclick = (e) => { if (e.target.id === "v109-modal") m.classList.add("hidden"); };
      document.body.appendChild(m);
    }
    const p = PERSONAS[MEM.persona] || PERSONAS.zamil;
    const alerts = buildProactiveAlerts();
    m.innerHTML = `
      <div class="w-full max-w-3xl h-[88vh] flex flex-col rounded-2xl bg-[#0c1322] border border-[#e5b869]/45 shadow-2xl overflow-hidden text-slate-100" dir="rtl">
        <div class="p-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#060911]">
          <div class="flex items-center gap-2">
            <span class="text-lg">🧠</span>
            <div>
              <div class="font-black text-sm text-[#f5d694]">غاما — المساعد الحي (ضمير × غاما) <span class="px-1.5 py-0.5 rounded bg-[#e5b869] text-[#060911] text-[9px] font-mono">V109</span></div>
              <div class="text-[10px] text-slate-400">4 ذاكرات حيّة · 6 شخصيات · كشف المشاعر · فهرس القوانين الرسمية · صدق «لا أعلم»</div>
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            <span id="v109-persona-lbl" class="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[10.5px] text-[#f5d694] font-bold">${p.emoji} ${p.name}</span>
            <button type="button" onclick="v109ShowMemory()" class="px-2 py-1 rounded-lg bg-sky-500/20 border border-sky-400/35 text-sky-200 text-[10.5px] font-bold">📚 الذاكرة</button>
            <button type="button" onclick="v109ClearMemory()" class="px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-200 text-[10.5px] font-bold">مسح</button>
            <button type="button" onclick="document.getElementById('v109-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
          </div>
        </div>

        <div class="px-3 py-2 border-b border-white/10 flex gap-1.5 overflow-x-auto bg-[#0a101d]">
          ${Object.entries(PERSONAS).map(([k, v]) => `<button type="button" data-v109-p="${k}" onclick="v109SetPersona('${k}')" title="${esc(v.desc)}">${v.emoji} ${v.name}</button>`).join("")}
        </div>

        ${alerts.length ? `<div class="px-3 py-1.5 bg-amber-500/10 border-b border-amber-400/20 text-[10.5px] text-amber-200 flex flex-wrap gap-x-3 gap-y-0.5">${alerts.map((a) => `<span>• ${esc(a)}</span>`).join("")}</div>` : ""}

        <div id="v109-chat" class="flex-1 overflow-y-auto p-3 flex flex-col gap-2"></div>

        <div class="px-3 pt-2 flex flex-wrap gap-1.5 bg-[#0a101d] border-t border-white/10">
          <button type="button" onclick="v109Quick('ما هي التخصصات الموجودة في مركز حمداني عدة')" class="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10.5px] text-slate-200">تخصصات حمداني عدة</button>
          <button type="button" onclick="v109ShowLaws()" class="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10.5px] text-emerald-200">📜 القوانين الرسمية (${LAWS_DB.length})</button>
          <button type="button" onclick="v109Quick('قانون التمهين 18-10')" class="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10.5px] text-slate-200">قانون التمهين</button>
          <button type="button" onclick="v109Quick('كم عرض مفتوح وطنيا')" class="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10.5px] text-slate-200">العروض الوطنية</button>
        </div>

        <div class="p-2.5 bg-[#0a101d] flex gap-1.5 items-center">
          <input id="v109-input" onkeydown="if(event.key==='Enter')v109Send()" placeholder="اكتب سؤالك لغاما..." class="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-[12px] text-white outline-none focus:border-[#e5b869]" />
          <button type="button" onclick="v109Send()" class="px-4 py-2 rounded-xl bg-[#e5b869] text-[#060911] font-extrabold text-[12px]">إرسال</button>
        </div>
      </div>`;

    m.classList.remove("hidden");
    window.v109SetPersona(MEM.persona);
    const box = document.getElementById("v109-chat");
    box.innerHTML = "";
    window.v109AppendChat("bot", p.greet, { persona: p, emotion: "محايد", source: "ترحيب" });
  };
})();
