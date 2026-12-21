/* Gamma V113 — Ultimate Smart Voice Brain (محرك البحث الصوتي الذكي)
 * Fixes the exact bug where glued words like "ماهي" + single word "حمداني" caused 0 matches.
 * Features:
 *  - Understands MSA + Algerian colloquial + glued words (ماهي، واش كاين، شحال، تاع، حمداني، قادة، فرندة...)
 *  - Single distinctive token match (score >= 1) resolves any of the 30 Tiaret institutions immediately
 *  - Directly fetches & caches ./data/rnfc_takwin_catalog.json + ./data/laws_db.json (zero dependency race)
 *  - Speaks concise, natural Arabic summary on TTS while displaying the full structured offer list on screen
 *  - ZERO Gemini API key nagging, ZERO fake data, ZERO auto-report on open
 */
(() => {
  "use strict";

  let LOCAL_CATALOG = null;
  let CATALOG_PROMISE = null;
  let OFFICIAL_LAWS = [];

  const ensureCatalog = () => {
    if (window.__v104Catalog && Array.isArray(window.__v104Catalog.tiaretOffers)) {
      LOCAL_CATALOG = window.__v104Catalog;
      return Promise.resolve(LOCAL_CATALOG);
    }
    if (LOCAL_CATALOG) return Promise.resolve(LOCAL_CATALOG);
    if (CATALOG_PROMISE) return CATALOG_PROMISE;
    CATALOG_PROMISE = fetch("./data/rnfc_takwin_catalog.json?v=110")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.tiaretOffers)) {
          LOCAL_CATALOG = d;
          window.__v104Catalog = d;
        }
        return LOCAL_CATALOG;
      })
      .catch(() => null);
    return CATALOG_PROMISE;
  };
  ensureCatalog();

  try {
    fetch("./data/laws_db.json?v=110")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && Array.isArray(d.documents)) OFFICIAL_LAWS = d.documents; })
      .catch(() => {});
  } catch (_) {}

  const normAr = (s) =>
    String(s ?? "")
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[إأآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();

  const stripAl = (w) => (w.length > 3 && w.startsWith("ال") ? w.slice(2) : w);

  const STOPWORDS = new Set([
    // Glued & standalone question words
    "ما", "ماهي", "ماهو", "ماهم", "ماهيا", "هي", "هو", "هم", "هن",
    "في", "من", "عن", "الي", "الى", "علي", "على", "مع", "عند", "لدي", "لدينا", "عندي", "عندنا",
    "كم", "كل", "هل", "خل", "ام", "لا", "نعم", "ايه", "اي", "بالصح", "اين", "وين", "كيف", "لماذا", "متي", "متى", "شحال",
    "التي", "الذي", "الذين", "هذا", "هذه", "هاذي", "هذي", "ذلك", "تلك", "هناك",
    "وش", "واش", "شنو", "شنهي", "وشنو", "كاين", "كاينه", "تاع", "نتاع", "ديال", "لي", "لنا", "لك",
    "اعطني", "اعطيني", "عطيني", "قل", "قللي", "قولي", "اخبرني", "وريني", "ابحث", "هات", "ممكن",
    "اريد", "نريد", "حاب", "بغيت", "ابغي", "شوف", "شوفلي", "عرفني",
    // Generic domain words
    "موجود", "موجوده", "موجودين", "مفتوح", "مفتوحه", "مفتوحين", "متاح", "متاحه", "متوفر", "متوفره",
    "مبرمج", "مبرمجه", "مقرر", "مقرره", "بها", "به", "فيه", "فيها",
    "تخصص", "تخصصات", "تخصصاتها", "عرض", "عروض", "عروضها", "فرع", "فروع", "شعبه", "شعب",
    "تكوين", "التكوين", "المهني", "مهني", "التمهين", "تمهين", "الوطني", "وطني", "المتخصص", "متخصص",
    "مركز", "مراكز", "معهد", "معاهد", "مؤسسه", "المؤسسه", "ولايه", "تيارت",
    "دوره", "الدوره", "فيفري", "سبتمبر", "اكتوبر", "افريل", "جانفي", "2025", "2026", "2027",
    "الشهيد", "شهيد", "الشهيده", "شهيده", "المجاهد", "مجاهد", "المجاهد المتوفي", "المتوفي",
    "اسماء", "قائمه", "كلها", "جميع", "الكل", "يا", "خالد", "غاما", "ضمير", "اقسام", "متعدد", "او", "و"
  ].map(normAr));

  // Common phonetic spelling variants in Tiaret institutions (voice recognition friendly)
  const ALIAS_MAP = {
    "تخمارت": "تخمرت",
    "سوقر": "السوقر",
    "رحويه": "رحوية",
    "كرمس": "كرمس",
    "ذهب": "الذهب",
    "حديد": "الحديد",
    "شلاله": "الشلالة",
    "قصر": "قصر",
    "دحموني": "الدحموني",
    "حماديه": "حمادية",
    "مدروسه": "مدروسة",
    "مدريسه": "مدريسة",
    "صفا": "الصفا",
    "زماله": "زمالة",
    "سانيه": "السانية",
    "ليلي": "ليلي",
    "توسنينه": "توسنينة",
    "حسني": "حسني",
    "اناث": "اناث",
    "الشروق": "الشروق",
    "شروق": "الشروق",
    "تيارت1": "تيارت 1",
    "تيارت2": "تيارت2",
    "معلوماتيه": "معلوماتية",
    "اعلام": "اعلام",
    "الي": "الي",
    "ميكانيك": "ميكانيك",
    "كهرباء": "كهرباء",
    "خياطه": "خياطة",
    "حلاقه": "حلاقة",
    "تبريد": "التبريد",
    "محاسبه": "المحاسبة",
    "امانه": "الامانة"
  };

  function extractDistinctTokens(qNorm) {
    const raw = qNorm.split(/\s+/).filter(Boolean);
    const out = [];
    for (let w of raw) {
      w = w.replace(/^(ب|ل|و|ف)/, (m, p1) => (w.length > 4 && ["ب", "ل", "و", "ف"].includes(p1) && !["بلقاسم", "بختة", "بومدين", "بوشيخي", "بوزيان", "فرندة", "فلاحة", "بحرية", "بوطويقة", "بن"].includes(w) ? "" : m));
      const base = stripAl(w);
      if (base.length < 2) continue;
      if (STOPWORDS.has(w) || STOPWORDS.has(base) || STOPWORDS.has("ال" + base)) continue;
      const mapped = normAr(ALIAS_MAP[base] || ALIAS_MAP[w] || base);
      out.push(mapped);
    }
    return Array.from(new Set(out));
  }

  function tokenMatchesWord(tok, hayNorm, hayWords) {
    if (hayNorm.includes(tok)) return true;
    for (const w of hayWords) {
      if (w === tok) return true;
      if (tok.length >= 4 && w.length >= 4 && (w.includes(tok) || tok.includes(w))) return true;
    }
    return false;
  }

  function scoreHay(hay, tokens) {
    if (!tokens.length) return 0;
    const h = normAr(hay);
    const words = h.split(" ").map(stripAl);
    let score = 0;
    for (const t of tokens) {
      if (tokenMatchesWord(t, h, words)) {
        // Weight longer distinctive tokens slightly higher
        score += t.length >= 5 ? 1.2 : 1.0;
      }
    }
    return score;
  }

  function getCatalog() {
    return window.__v104Catalog || LOCAL_CATALOG || null;
  }
  function getInsts() {
    const list = (typeof state !== "undefined" && state && Array.isArray(state.institutions)) ? state.institutions : [];
    return list.filter((i) => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
  }
  function getStaff() {
    return (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
  }

  function formatInstOffers(grp, list) {
    const uniqueSpecs = [];
    const seen = new Set();
    for (const o of list) {
      const k = `${o.sc}|${o.c}|${o.m}`;
      if (!seen.has(k)) {
        seen.add(k);
        uniqueSpecs.push({ sa: o.sa, sc: o.sc, c: o.c, m: o.m });
      }
    }
    const cleanName = grp.name.replace(/\s+/g, " ").trim();
    const lines = uniqueSpecs.slice(0, 15).map((u) => `• ${u.sa} (${u.sc}) — ${u.c} · ${u.m}`).join("\n");
    const more = uniqueSpecs.length > 15 ? `\n... و${uniqueSpecs.length - 15} عرضاً إضافياً داخل كتالوج V113.` : "";
    return `التخصصات المفتوحة في ${cleanName} (${grp.code}) لدورة فيفري 2027 (${list.length} عرضاً):\n${lines}${more}`;
  }

  function searchFeb2027Offers(tokens, qNorm) {
    const cat = getCatalog();
    if (!cat || !Array.isArray(cat.tiaretOffers) || !cat.tiaretOffers.length) return null;
    const offers = cat.tiaretOffers;

    // 1. Explicit national question (before matching "الوطني" inside INSFP names!)
    if (/(وطنيا|على المستوى الوطني|الجزائر|كل الولايات|كامل التراب)/.test(qNorm) && !/(معهد|مركز|حمداني|قاده|زياني|فرنده|سوقر|شلاله|مدروسه|مدريسه|مهديه)/.test(qNorm)) {
      const meta = cat.meta || {};
      return `وطنياً في دورة فيفري 2027: ${meta.nationalTotalOffers} عرضاً مفتوحاً عبر ${meta.nationalWilayas} ولاية (${meta.nationalSpecialties} تخصصاً و${meta.nationalBranches} شعبة).`;
    }

    // 2. Group all 183 Tiaret offers by institution code
    const instGroups = new Map();
    for (const o of offers) {
      if (!instGroups.has(o.ic)) {
        instGroups.set(o.ic, { code: o.ic, name: o.in, offers: [] });
      }
      instGroups.get(o.ic).offers.push(o);
    }

    // 3. Match institution even from a SINGLE distinctive token (e.g. "حمداني", "قادة", "فرندة", "1401")
    if (tokens.length) {
      // Remove pure cert/mode words when scoring institution name so "bts" doesn't pollute inst score
      const instTokens = tokens.filter((t) => !/^(bts|cap|cmp|cqp|bt|cfps|حضوري|تمهين|مسائي|معابر|تاهيلي|ماكثات|بطاله)$/.test(t));
      if (instTokens.length) {
        let best = null;
        let bestScore = 0;
        let bestLenBonus = 0;
        for (const grp of instGroups.values()) {
          // Strip common words from institution name for tighter precision
          const coreName = grp.name.replace(/(مركز|التكوين|المهني|و التمهين|والتمهين|المعهد|الوطني|المتخصص|في|الشهيد|الشهيدة|المجاهد|المتوفى)/g, " ");
          const sc = scoreHay(`${grp.code} ${coreName}`, instTokens);
          if (sc > 0) {
            // Bonus if exact token matches martyr surname or commune
            const bonus = instTokens.reduce((acc, t) => acc + (normAr(coreName).split(" ").includes(t) ? 1 : 0), 0);
            if (sc > bestScore || (sc === bestScore && bonus > bestLenBonus)) {
              bestScore = sc;
              bestLenBonus = bonus;
              best = grp;
            }
          }
        }
        if (best) {
          const coreName = best.name.replace(/(مركز|التكوين|المهني|و التمهين|والتمهين|المعهد|الوطني|المتخصص|في|الشهيد|الشهيدة|المجاهد|المتوفى)/g, " ");
          const leftover = tokens.filter((t) => scoreHay(`${best.code} ${coreName}`, [t]) === 0);
          let list = best.offers;
          if (leftover.length) {
            const narrowed = list.filter((o) => scoreHay(`${o.sc} ${o.sa} ${o.sf} ${o.c} ${o.m} ${o.br}`, leftover) > 0);
            if (narrowed.length) list = narrowed;
          }
          return formatInstOffers(best, list);
        }
      }
    }

    // 4. Search across ALL Tiaret offers by specialty / certificate / mode
    if (tokens.length) {
      const scored = offers
        .map((o) => ({ o, s: scoreHay(`${o.sc} ${o.sa} ${o.sf} ${o.c} ${o.m} ${o.br} ${o.in} ${o.ic}`, tokens) }))
        .filter((x) => x.s >= 1)
        .sort((a, b) => b.s - a.s);
      if (scored.length) {
        const topScore = scored[0].s;
        const bestRows = scored.filter((x) => x.s >= Math.max(1, topScore - 0.5));
        const lines = bestRows.slice(0, 12).map(({ o }) => `• ${o.sa} (${o.sc}) — ${o.c} | ${o.m} | ${o.in}`);
        const more = bestRows.length > 12 ? `\n... و${bestRows.length - 12} عرضاً إضافياً داخل كتالوج V113.` : "";
        return `عروض دورة فيفري 2027 المطابقة في تيارت (${bestRows.length} عرضاً):\n${lines.join("\n")}${more}`;
      }
    }

    // 5. General summary if asked without specific name
    if (!tokens.length && /(عروض|عرض|تخصص|تخصصات|فيفري|مفتوح|موجود)/.test(qNorm)) {
      const meta = cat.meta || {};
      return `نعم، لديّ الآن ${meta.tiaretTotalOffers} عرضاً مفتوحاً في ${meta.tiaretInstitutions} مؤسسة بولاية تيارت لدورة فيفري 2027 (${meta.tiaretUniqueSpecialties} تخصصاً)، و${meta.nationalTotalOffers} عرضاً وطنياً. اذكر اسم المؤسسة أو التخصص وسأعرضه لك فوراً.`;
    }
    if (/(عروض|عرض|تخصص|تخصصات|فيفري|مفتوح)/.test(qNorm)) {
      const meta = cat.meta || {};
      return `في ولاية تيارت لدورة فيفري 2027: ${meta.tiaretTotalOffers} عرضاً مفتوحاً في ${meta.tiaretInstitutions} مؤسسة (${meta.tiaretUniqueSpecialties} تخصصاً). اذكر اسم المؤسسة أو التخصص وسأسرده لك فوراً.`;
    }
    return null;
  }

  window.v95SovereignAnswer = function (rawQuestion) {
    const qRaw = String(rawQuestion || "").trim();
    const q = normAr(qRaw);
    if (!q) return null;
    const tokens = extractDistinctTokens(q);

    // 1. Official decrees / laws
    if (/(جريده|جرائد|مرسوم|مراسيم|قانون|قوانين|تشريع|joradp)/.test(q) && OFFICIAL_LAWS.length) {
      const lawHits = tokens.length
        ? OFFICIAL_LAWS.filter((l) => scoreHay(`${l.ref} ${l.title} ${(l.keywords || []).join(" ")} ${l.year}`, tokens) > 0)
        : OFFICIAL_LAWS;
      const list = lawHits.length ? lawHits : OFFICIAL_LAWS;
      return `المراجع القانونية الرسمية (${list.length}):\n` + list.slice(0, 8).map((l) => `• ${l.ref}: ${l.title}`).join("\n");
    }

    // 2. Feb 2027 Tiaret open offers / specialties FIRST
    const offerAns = searchFeb2027Offers(tokens, q);
    if (offerAns) return offerAns;

    const insts = getInsts();
    const staff = getStaff();

    // 3. Sector summary
    if (/(كم مؤسسه|عدد المؤسسات|ملخص القطاع|احصاء القطاع|وضع القطاع)/.test(q)) {
      const req = staff.reduce((a, s) => a + Number(s.requiredHours || 0), 0);
      const done = staff.reduce((a, s) => a + Number(s.completedHours || 0), 0);
      const pct = req > 0 ? Math.round((done / req) * 100) : 0;
      return `ولاية تيارت تضم ${insts.length} مؤسسة معتمدة و${staff.length} أستاذ مسجّل، بنسبة إنجاز ${pct}% (${done} من ${req} ساعة).`;
    }

    // 4. Institutions & Staff (strict distinctive token match)
    if (tokens.length) {
      const instHits = insts
        .map((i) => ({ i, s: scoreHay(`${i.name || ""} ${i.code || ""} ${i.commune || ""} ${i.address || ""}`, tokens) }))
        .filter((x) => x.s >= 1)
        .sort((a, b) => b.s - a.s)
        .slice(0, 3);

      const staffHits = staff
        .map((st) => ({ st, s: scoreHay(`${st.name || ""} ${st.specialty || ""} ${st.role || ""}`, tokens) }))
        .filter((x) => x.s >= 1)
        .sort((a, b) => b.s - a.s)
        .slice(0, 4);

      const out = [];
      for (const { i } of instHits) {
        const own = staff.filter((s) => String(s.instId || s.institutionId || "") === String(i.id || i.code || ""));
        out.push(`${i.name || i.code}${i.commune ? " (" + i.commune + ")" : ""} — ${own.length} أستاذ مسجّل.`);
      }
      for (const { st } of staffHits) {
        out.push(`${st.name || "غير مسمّى"} — ${st.specialty || st.role || ""} (${st.completedHours || 0}/${st.requiredHours || 0} س).`);
      }
      if (out.length) return out.map((x) => "• " + x).join("\n");
    }

    return `لم أجد نتيجة مطابقة لـ «${qRaw}». جرّب ذكر اسم المؤسسة أو الشهيد أو التخصص مباشرةً (مثال: «حمداني»، «قادة بلقاسم»، «فرندة»، «BTS»).`;
  };

  // Make spoken voice crisp & human (short headline + top names without reading long codes)
  function toSpokenSummary(fullText) {
    const lines = String(fullText || "").split("\n").filter(Boolean);
    if (lines.length <= 3) return fullText;
    const head = lines[0];
    const items = lines.slice(1, 5).map((l) => l.replace(/^[•\-\s]+/, "").replace(/\([^)]*\)/g, "").replace(/—.*/, "").trim()).filter(Boolean);
    const rest = lines.length - 1 - items.length;
    return `${head} أبرزها: ${items.join("، ")}${rest > 0 ? `، بالإضافة إلى ${rest} عروض أخرى معروضة على الشاشة.` : "."}`;
  }

  // Patch voice handler cleanly
  const patchVoice = () => {
    if (typeof window.handleVoiceEmployeeCommand !== "function") return;
    if (window.handleVoiceEmployeeCommand.__v113TopBrain) return;
    const orig = window.handleVoiceEmployeeCommand;
    const __v113BrainHandler = async function (rawCmd) {
      const cmd = String(rawCmd || "").trim();
      const nCmd = normAr(cmd);

      if (/عراف|تنبؤ|مونت كارلو|oracle/.test(nCmd)) {
        if (typeof window.v95OpenOracle === "function") {
          window.v95OpenOracle();
          if (typeof voiceEmpSay === "function") voiceEmpSay("فتحتُ محرك العرّاف.", false);
          return;
        }
      }

      // Always ensure catalog is loaded BEFORE answering!
      if (/(تخصص|تخصصات|عرض|عروض|فيفري|rnfc|تكوين|جريده|مرسوم|قانون|حمداني|قاده|زياني|فرنده|سوقر|شلاله|مدروسه|مدريسه|مهديه|رحويه|كرمس|تخمارت|تخمرت|دحموني|حماديه|مشرع|زماله|توسنينه|حسني|ليلي|اناث|شروق|bts|cap|cmp|cqp|cfps)/.test(nCmd)) {
        await ensureCatalog();
        const reply = window.v95SovereignAnswer(cmd);
        if (reply && typeof voiceEmpSay === "function") {
          // Put FULL text on screen and speak concise natural Arabic summary
          const el = document.getElementById("voice-emp-text");
          const spoken = toSpokenSummary(reply);
          voiceEmpSay(spoken, false);
          if (el) { el.textContent = reply; el.title = reply; }
          return;
        }
      }

      const origSay = window.voiceEmpSay;
      window.voiceEmpSay = function (msg, ...rest) {
        if (typeof msg === "string" && /مفتاح Gemini|Gemini API|دون الحاجة إلى مفتاح/.test(msg)) {
          const ans = window.v95SovereignAnswer(cmd);
          return origSay(toSpokenSummary(ans), ...rest);
        }
        return origSay(msg, ...rest);
      };
      try {
        await orig(cmd);
      } finally {
        window.voiceEmpSay = origSay;
      }
    };
    __v113BrainHandler.__v113TopBrain = true;
    window.handleVoiceEmployeeCommand = __v113BrainHandler;
  };

  window.handleVoiceEmployeeCommand = window.handleVoiceEmployeeCommand;
  // Re-assert top-level priority after all deferred scripts mount
  setTimeout(patchVoice, 900);
  setTimeout(patchVoice, 2200);
  setTimeout(patchVoice, 4000);
})();
