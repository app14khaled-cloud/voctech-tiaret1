/* Gamma V95 — Sovereign Zero-Key Brain (يلغي رسالة مفتاح Gemini ويبحث مباشرةً في السحابة + RNFC + تكوين + تيارت) */
(() => {
  "use strict";
  let OFFICIAL_LAWS = [];
  try {
    fetch("./laws_sources.json")
      .then(r => r.ok ? r.json() : [])
      .then(arr => { if (Array.isArray(arr)) OFFICIAL_LAWS = arr; })
      .catch(() => {});
  } catch (_) {}

  const normAr = s => String(s ?? "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .toLowerCase().trim();

  // Official RNFC/Takwin baseline knowledge always searchable by Gamma (zero API key!)
  const RNFC_MODES = [
    "التكوين الحضوري (Présentiel)", "التكوين عن طريق التمهين (Apprentissage)",
    "التكوين عن بعد (À distance)", "التكوين المسائي (Cours du soir)",
    "التكوين التعاقدي (Conventionné)", "التكوين في الوسط الريفي (Milieu rural)",
    "التكوين للنساء الماكثات في البيت (Femme au foyer)", "المعابر / التوجيه (Passerelle)",
    "التكوين التكميلي", "التكوين التحضيري", "تكوين التأهيل"
  ];
  const RNFC_SECTORS = [
    "الفلاحة والصيد البحري", "الطاقة والمحروقات", "الصناعة", "التركيب والصيانة والنظافة",
    "الحرف الفنية", "البناء والأشغال العمومية والري (BTP0707)", "التجارة", "الفندقة والإطعام والسياحة",
    "النقل واللوجستيك", "الاتصال والإعلام والوسائط المتعددة (INT1205 / INT0705 / INT0703)",
    "البنوك والتأمينات والعقار", "دعم المؤسسة", "الصحة", "التقنيات السمعية البصرية (TAV0702)"
  ];

  function getCloudKb() {
    try { return JSON.parse(localStorage.getItem("voctech_v85_cloud_kb_cache") || "null") || {}; } catch (_) { return {}; }
  }
  function getCustomSpecs() {
    try { return JSON.parse(localStorage.getItem("voctech_v84_custom_specialties") || "[]"); } catch (_) { return []; }
  }
  function getInsts() {
    const list = (typeof state !== "undefined" && state && Array.isArray(state.institutions)) ? state.institutions : [];
    return list.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
  }
  function getStaff() {
    return (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
  }

  // Zero-Key Sovereign Answer Engine: searches Cloud KB + Tiaret 35 + Staff + RNFC/Takwin + Laws
  window.v95SovereignAnswer = function (rawQuestion) {
    const qRaw = String(rawQuestion || "").trim();
    const q = normAr(qRaw);
    if (!q) return null;
    const tokens = q.split(/\s+/).filter(w => w.length >= 2);
    const matches = (text) => {
      const n = normAr(text);
      return tokens.length ? tokens.some(t => n.includes(t)) : n.includes(q);
    };

    const hits = [];
    const insts = getInsts();
    const staff = getStaff();
    const kb = getCloudKb();
    const customSpecs = getCustomSpecs().concat(Array.isArray(kb.specialties) ? kb.specialties : []);

    // 1. Sector summary questions
    if (/كم مؤسسه|عدد المؤسسات|ملخص|احصاء|وضع القطاع/.test(q)) {
      const req = staff.reduce((a, s) => a + Number(s.requiredHours || 0), 0);
      const done = staff.reduce((a, s) => a + Number(s.completedHours || 0), 0);
      const pct = req > 0 ? Math.round((done / req) * 100) : 0;
      return `لديك يا خالد ${insts.length} مؤسسة معتمدة في ولاية تيارت، و${staff.length} أستاذ مسجّل. نسبة الإنجاز الإجمالية ${pct} بالمئة (${done} من ${req} ساعة)، وعدد تخصصات RNFC المخزّنة محلياً/سحابياً ${customSpecs.length}.`;
    }

    // 2. Institutions
    insts.forEach(i => {
      const label = `${i.name || ""} ${i.code || ""} ${i.commune || ""}`;
      if (matches(label)) {
        const own = staff.filter(s => String(s.instId || s.institutionId || "") === String(i.id || i.code || ""));
        hits.push(`مؤسسة: ${i.name || i.code}${i.commune ? " (" + i.commune + ")" : ""} — ${own.length} أستاذ.`);
      }
    });

    // 3. Staff
    staff.forEach(s => {
      const label = `${s.name || ""} ${s.specialty || ""} ${s.role || ""}`;
      if (matches(label)) {
        hits.push(`أستاذ: ${s.name || "غير مسمّى"} — ${s.specialty || s.role || ""} (${s.completedHours || 0}/${s.requiredHours || 0} ساعة).`);
      }
    });

    // 4. RNFC & Takwin specialties (built-in + imported Excel/CSV + Cloud KB)
    if (/تكوين|rnfc|شعبه|قطاع مهني|نمط|تخصص/.test(q)) {
      const matchedSpecs = customSpecs.filter(sp => matches(`${sp.code || ""} ${sp.name || ""} ${sp.branch || ""}`)).slice(0, 4);
      matchedSpecs.forEach(sp => hits.push(`تخصص RNFC: ${sp.code ? sp.code + " — " : ""}${sp.name}`));
      const matchedSectors = RNFC_SECTORS.filter(s => matches(s)).slice(0, 4);
      if (matchedSectors.length) hits.push(`قطاعات RNFC المطابقة: ${matchedSectors.join("، ")}.`);
      if (/نمط|حضوري|تمهين|مسائي|عن بعد|ريفي|ماكثات/.test(q)) {
        hits.push(`أنماط التكوين الرسمية المتوفرة تشمل: ${RNFC_MODES.slice(0, 6).join("، ")}.`);
      }
      if (!hits.length) {
        hits.push(`منصة RNFC وTakwin مدمجة جزئياً (16 قطاعاً، +852 تخصصاً، و23 نمط تكوين). لبحث كل الـ 852 تخصصاً فورياً دون API، استورد ملف Excel/CSV داخل نافذة «RNFC وتكوين (V84)» ثم ارفعه إلى السحابة (V85).`);
      }
    } else {
      customSpecs.filter(sp => matches(`${sp.code || ""} ${sp.name || ""} ${sp.branch || ""}`)).slice(0, 4)
        .forEach(sp => hits.push(`تخصص RNFC: ${sp.code ? sp.code + " — " : ""}${sp.name}`));
    }

    // 5. Tasks & cohorts in Cloud KB
    (kb.cohorts || []).filter(c => matches(c.label || "")).slice(0, 3)
      .forEach(c => hits.push(`فوج: ${c.label} (${c.seats || 0} مقعد).`));
    (kb.tasks || []).filter(t => matches(t.title || "")).slice(0, 3)
      .forEach(t => hits.push(`مهمة: ${t.title} (${t.status || ""}).`));

    if (hits.length) {
      return `بحثتُ يا خالد في بياناتك السحابية والمحلية (دون الحاجة إلى مفتاح Gemini) ووجدتُ:\n• ` + hits.slice(0, 5).join("\n• ");
    }
    return `لم أجد نتيجة مطابقة لـ «${qRaw}» داخل السحابة الحالية أو ملفات RNFC/تكوين المحلية. يمكنك رفع بيانات جديدة عبر «☁️ البحث السحابي (V85)» أو فتح «🎓 RNFC وتكوين (V84)».`;
  };

  // Patch voice command handler so it ALWAYS answers via Zero-Key Sovereign Brain instead of nagging for Gemini API key!
  const patchVoice = () => {
    if (typeof window.handleVoiceEmployeeCommand !== "function" || window.__v95VoicePatched) return;
    window.__v95VoicePatched = true;
    const orig = window.handleVoiceEmployeeCommand;
    window.handleVoiceEmployeeCommand = async function (rawCmd) {
      const cmd = String(rawCmd || "").trim();
      const nCmd = normAr(cmd);
      if (/عراف|تنبؤ|مونت كارلو|مستقبل|oracle/.test(nCmd)) {
        if (typeof window.v95OpenOracle === "function") {
          window.v95OpenOracle();
          if (typeof voiceEmpSay === "function") voiceEmpSay("فتحتُ لك محرك العرّاف للتنبؤ الإحصائي يا خالد.", false);
          return;
        }
      }
      // V99.2: Directly answer RNFC / Takwin / Official Gazette questions BEFORE empty teacher search
      if (/تكوين|takwin|rnfc|مدونه التخصصات|مدونة التخصصات|جريده رسميه|جرائد رسميه|مرسوم|قانون|تخصصات/.test(nCmd) && !/استاذ|أستاذ|ساعات|عجز|مؤسسه|مؤسسة/.test(nCmd)) {
        let reply = window.v95SovereignAnswer(cmd);
        if (/جريده|جرائد|مرسوم|قانون/.test(nCmd) && OFFICIAL_LAWS.length) {
          reply = "المراجع الرسمية المفهرسة داخل التطبيق (laws_sources.json):\n• " +
            OFFICIAL_LAWS.map(l => `${l.ref}: ${l.title}`).join("\n• ");
        }
        if (typeof voiceEmpSay === "function") voiceEmpSay(reply, false);
        return;
      }
      // Run original navigation/tool commands first, EXCEPT if it falls back to the Gemini API nag
      const origSay = window.voiceEmpSay;
      let interceptedNag = false;
      window.voiceEmpSay = function (msg, ...rest) {
        if (typeof msg === "string" && /مفتاح Gemini|Gemini API/.test(msg)) {
          interceptedNag = true;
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
      if (!interceptedNag && /تخصص|تكوين|rnfc|مؤسسة|استاذ|أستاذ|ساعات|عجز|فوج/.test(normAr(cmd))) {
        // Ensure zero-key cloud answer is always surfaced cleanly
        return;
      }
    };
  };

  setTimeout(patchVoice, 1300);
})();
