/* Gamma V109 — Sovereign Smart Answer Engine
 * Fixes:
 *  - Stops false-matching generic words like "مركز" to unrelated institutions (e.g. مدروسة 0 أستاذ).
 *  - Removes repetitive nagging about "دون الحاجة إلى مفتاح Gemini" / cloud KB.
 *  - Searches Feb 2027 Tiaret open offers (183 offers, 30 institutions) & national catalog FIRST
 *    whenever the user asks about specialties, offers, or a specific center/institute.
 */
(() => {
  "use strict";
  let OFFICIAL_LAWS = [];
  try {
    fetch("./laws_sources.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((arr) => { if (Array.isArray(arr)) OFFICIAL_LAWS = arr; })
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

  // Strip Arabic "ال" prefix for matching (e.g. التخصصات -> تخصصات)
  const stripAl = (w) => (w.length > 3 && w.startsWith("ال") ? w.slice(2) : w);

  const STOPWORDS = new Set([
    "ما", "هي", "هو", "هم", "في", "من", "عن", "الي", "على", "علي", "كم", "كل", "هل",
    "التي", "الذي", "الذين", "هذا", "هذه", "ذلك", "هناك", "لدي", "لدينا", "عندي",
    "عندنا", "لي", "لنا", "لك", "بها", "به", "فيه", "فيها",
    "موجود", "موجوده", "موجودين", "مفتوح", "مفتوحه", "متاح", "متاحه", "مقرره", "مبرمجه",
    "تخصص", "تخصصات", "عرض", "عروض", "فرع", "فروع", "تكوين", "التكوين", "المهني", "مهني",
    "التمهين", "تمهين", "مركز", "معهد", "مؤسسه", "المؤسسه", "ولايه", "دوره", "فيفري", "سبتمبر",
    "2026", "2027", "الشهيد", "شهيد", "المجاهد", "مجاهد", "اسماء", "قائمه", "اعطني",
    "اخبرني", "قل", "ابحث", "هات", "ممكن", "اريد", "نريد", "وش", "واش", "شنو", "يا", "خالد",
    "غاما", "الوطني", "المتخصص", "اقسام", "متعدد", "مثال", "حسب", "او", "و"
  ].map(normAr));

  function extractDistinctTokens(qNorm) {
    return qNorm
      .split(/\s+/)
      .map((w) => stripAl(w.trim()))
      .filter((w) => w.length >= 2 && !STOPWORDS.has(w) && !STOPWORDS.has("ال" + w));
  }

  function scoreText(hay, tokens) {
    if (!tokens.length) return 0;
    const h = normAr(hay);
    const words = h.split(" ").map(stripAl);
    let hits = 0;
    for (const t of tokens) {
      if (h.includes(t) || words.some((w) => w.includes(t) || (t.length >= 4 && w.length >= 4 && t.includes(w)))) {
        hits++;
      }
    }
    return hits;
  }

  function getCatalog() {
    return window.__v104Catalog || null;
  }
  function getInsts() {
    const list = (typeof state !== "undefined" && state && Array.isArray(state.institutions)) ? state.institutions : [];
    return list.filter((i) => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
  }
  function getStaff() {
    return (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
  }

  function searchFeb2027Offers(tokens, qNorm) {
    const cat = getCatalog();
    if (!cat || !Array.isArray(cat.tiaretOffers) || !cat.tiaretOffers.length) return null;
    const offers = cat.tiaretOffers;
    if (/(وطنيا|على المستوى الوطني|الجزائر|كل الولايات)/.test(qNorm) && !/(معهد|مركز)/.test(qNorm)) {
      const meta = cat.meta || {};
      return `وطنياً في دورة فيفري 2027: ${meta.nationalTotalOffers} عرضاً مفتوحاً عبر ${meta.nationalWilayas} ولاية (${meta.nationalSpecialties} تخصصاً و${meta.nationalBranches} شعبة).`;
    }

    // 1. Check if the user is targeting a specific institution (e.g. حمداني عدة, مدروسة, فرندة, 1401)
    const instGroups = new Map();
    for (const o of offers) {
      if (!instGroups.has(o.ic)) {
        instGroups.set(o.ic, { code: o.ic, name: o.in, offers: [] });
      }
      instGroups.get(o.ic).offers.push(o);
    }

    let bestInst = null;
    let bestInstScore = 0;
    if (tokens.length) {
      for (const grp of instGroups.values()) {
        const sc = scoreText(`${grp.code} ${grp.name}`, tokens);
        if (sc > bestInstScore) {
          bestInstScore = sc;
          bestInst = grp;
        }
      }
    }

    // Require strong match if only 1 token matches and it is very short, otherwise accept
    if (bestInst && bestInstScore >= Math.min(tokens.length, 2) && bestInstScore > 0) {
      // Check if user also filtered by a specialty/cert token inside that institution
      const leftover = tokens.filter((t) => scoreText(`${bestInst.code} ${bestInst.name}`, [t]) === 0);
      let list = bestInst.offers;
      if (leftover.length) {
        const narrowed = list.filter((o) => scoreText(`${o.sc} ${o.sa} ${o.sf} ${o.c} ${o.m} ${o.br}`, leftover) > 0);
        if (narrowed.length) list = narrowed;
      }
      const uniqueSpecs = [];
      const seen = new Set();
      for (const o of list) {
        const k = `${o.sc}|${o.c}|${o.m}`;
        if (!seen.has(k)) {
          seen.add(k);
          uniqueSpecs.push(`• ${o.sa} (${o.sc}) — ${o.c} · ${o.m}`);
        }
      }
      const shown = uniqueSpecs.slice(0, 15).join("\n");
      const more = uniqueSpecs.length > 15 ? `\n... و${uniqueSpecs.length - 15} عرضاً إضافياً داخل كتالوج V109.` : "";
      return `التخصصات المفتوحة في ${bestInst.name} (${bestInst.code}) لدورة فيفري 2027 (${list.length} عرضاً):\n${shown}${more}`;
    }

    // 2. Otherwise search offers by specialty / certificate / mode
    if (tokens.length) {
      const scored = offers
        .map((o) => ({ o, s: scoreText(`${o.sc} ${o.sa} ${o.sf} ${o.c} ${o.m} ${o.br} ${o.in} ${o.ic}`, tokens) }))
        .filter((x) => x.s >= Math.min(tokens.length, 2))
        .sort((a, b) => b.s - a.s);
      if (scored.length) {
        const lines = scored.slice(0, 10).map(({ o }) => `• ${o.sa} (${o.sc}) — ${o.c} | ${o.m} | ${o.in}`);
        const more = scored.length > 10 ? `\n... و${scored.length - 10} عرضاً إضافياً.` : "";
        return `عروض دورة فيفري 2027 المطابقة في تيارت (${scored.length} عرضاً):\n${lines.join("\n")}${more}`;
      }
    }

    // 3. Summary if user asked generally about open offers/specialties
    if (/(عروض|عرض|تخصص|تخصصات|فيفري|مفتوح)/.test(qNorm)) {
      const meta = cat.meta || {};
      if (/(وطني|الوطن|الجزائر)/.test(qNorm)) {
        return `وطنياً في دورة فيفري 2027: ${meta.nationalTotalOffers} عرضاً مفتوحاً عبر ${meta.nationalWilayas} ولاية (${meta.nationalSpecialties} تخصصاً و${meta.nationalBranches} شعبة).`;
      }
      return `في ولاية تيارت لدورة فيفري 2027: ${meta.tiaretTotalOffers} عرضاً مفتوحاً في ${meta.tiaretInstitutions} مؤسسة (${meta.tiaretUniqueSpecialties} تخصصاً). اذكر اسم المؤسسة أو التخصص وسأسرده لك فوراً.`;
    }
    return null;
  }

  window.v95SovereignAnswer = function (rawQuestion) {
    const qRaw = String(rawQuestion || "").trim();
    const q = normAr(qRaw);
    if (!q) return null;
    const tokens = extractDistinctTokens(q);

    // 1. Official decrees/laws
    if (/(جريده|جرائد|مرسوم|قانون|تشريع)/.test(q) && OFFICIAL_LAWS.length) {
      return "المراجع القانونية الرسمية المسجّلة:\n• " + OFFICIAL_LAWS.map((l) => `${l.ref}: ${l.title}`).join("\n• ");
    }

    // 2. Feb 2027 Tiaret open offers / specialties FIRST (if catalog is loaded)
    const offerAns = searchFeb2027Offers(tokens, q);
    if (offerAns) return offerAns;

    const insts = getInsts();
    const staff = getStaff();

    // 3. Sector summary (explicit ask only)
    if (/(كم مؤسسه|عدد المؤسسات|ملخص القطاع|احصاء القطاع|وضع القطاع)/.test(q)) {
      const req = staff.reduce((a, s) => a + Number(s.requiredHours || 0), 0);
      const done = staff.reduce((a, s) => a + Number(s.completedHours || 0), 0);
      const pct = req > 0 ? Math.round((done / req) * 100) : 0;
      return `ولاية تيارت تضم ${insts.length} مؤسسة معتمدة و${staff.length} أستاذ مسجّل، بنسبة إنجاز ${pct}% (${done} من ${req} ساعة).`;
    }

    // 4. Institutions & Staff — ranked by DISTINCT tokens (NO generic "مركز" false match!)
    if (tokens.length) {
      const instHits = insts
        .map((i) => ({ i, s: scoreText(`${i.name || ""} ${i.code || ""} ${i.commune || ""} ${i.address || ""}`, tokens) }))
        .filter((x) => x.s >= tokens.length)
        .sort((a, b) => b.s - a.s)
        .slice(0, 3);

      const staffHits = staff
        .map((st) => ({ st, s: scoreText(`${st.name || ""} ${st.specialty || ""} ${st.role || ""}`, tokens) }))
        .filter((x) => x.s >= tokens.length)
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
      if (out.length) return out.join("\n• ").replace(/^/, "• ");
    }

    return `لم أجد نتيجة مطابقة لـ «${qRaw}». جرّب ذكر اسم المؤسسة أو الشهيد أو التخصص مباشرةً (مثال: «تخصصات حمداني عدة»).`;
  };

  // Patch voice handler cleanly — route specialty/offer/institution questions straight to the smart engine
  const patchVoice = () => {
    if (typeof window.handleVoiceEmployeeCommand !== "function" || window.__v95VoicePatched) return;
    window.__v95VoicePatched = true;
    const orig = window.handleVoiceEmployeeCommand;
    window.handleVoiceEmployeeCommand = async function (rawCmd) {
      const cmd = String(rawCmd || "").trim();
      const nCmd = normAr(cmd);

      if (/عراف|تنبؤ|مونت كارلو|oracle/.test(nCmd)) {
        if (typeof window.v95OpenOracle === "function") {
          window.v95OpenOracle();
          if (typeof voiceEmpSay === "function") voiceEmpSay("فتحتُ محرك العرّاف.", false);
          return;
        }
      }

      // Immediately answer ANY specialty / offer / law / Feb 2027 question from the real catalog
      if (/(تخصص|تخصصات|عرض|عروض|فيفري|rnfc|تكوين|جريده|مرسوم|قانون)/.test(nCmd)) {
        const reply = window.v95SovereignAnswer(cmd);
        if (reply && typeof voiceEmpSay === "function") {
          voiceEmpSay(reply, false);
          return;
        }
      }

      const origSay = window.voiceEmpSay;
      window.voiceEmpSay = function (msg, ...rest) {
        if (typeof msg === "string" && /مفتاح Gemini|Gemini API|دون الحاجة إلى مفتاح/.test(msg)) {
          const ans = window.v95SovereignAnswer(cmd);
          return origSay(ans, ...rest);
        }
        return origSay(msg, ...rest);
      };
      try {
        await orig(cmd);
      } finally {
        window.voiceEmpSay = origSay;
      }
    };
  };

  setTimeout(patchVoice, 1200);
})();
