/* Gamma V84 — Official RNFC & Takwin Specialties Hub (Verified Official Structure) */
(() => {
  "use strict";
  const CUSTOM_SPEC_KEY = "voctech_v84_custom_specialties";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

  // Verified live official KPIs from rnfc.dz/about & rnfc.dz/secteurs
  const RNFC_KPIS = { sectors: 16, specialties: "+852", compUnits: "+1,345", competencies: "+10,364" };

  // Official Professional Sectors from rnfc.dz
  const RNFC_SECTORS = [
    { name: "الزراعة والصيد", fields: "8 مجالات متخصصة" },
    { name: "الطاقة، الاستخراج والمحروقات", fields: "4 مجالات متخصصة" },
    { name: "الصناعة", fields: "17 مجالاً متخصصاً" },
    { name: "التركيب، الصيانة والنظافة", fields: "8 مجالات متخصصة" },
    { name: "الحرف الفنية", fields: "8 مجالات متخصصة" },
    { name: "البناء، الأشغال العمومية والري", fields: "8 مجالات متخصصة" },
    { name: "التجارة", fields: "قطاع رسمي" },
    { name: "الفندقة، الإطعام والسياحة", fields: "قطاع رسمي" },
    { name: "النقل واللوجستيك", fields: "قطاع رسمي" },
    { name: "الاتصال، الإعلام والوسائط المتعددة", fields: "قطاع رسمي" },
    { name: "البنوك، التأمينات والعقار", fields: "قطاع رسمي" },
    { name: "دعم المؤسسة", fields: "قطاع رسمي" },
    { name: "الصحة", fields: "قطاع رسمي" }
  ];

  // All 23 Official Training Modes verbatim from https://takwin.dz/Modeformationtableinfo
  const TAKWIN_MODES = [
    [1, "حضوري أولي", "Présentiel"],
    [2, "التكوين المهني المتواصل", "Formation Continue"],
    [3, "الدروس المسائية", "Cours du Soir"],
    [4, "في المؤسسات العقابية", "EN MILIEU CARCERAL"],
    [5, "تكوين المرأة الماكثة في البيت", "Femme au Foyer"],
    [6, "التكوين التعاقدي", "Formation Conventionnée"],
    [7, "التكوين عن طريق المعابر", "Formation Passerelle"],
    [8, "التعليم المهني", "Enseignement professionnel"],
    [9, "تأهيلي أولي", "QUALIFIANTE INITIALE"],
    [10, "تكوين عن طريق التمهين", "Formation par Apprentissage"],
    [11, "محو الأمية - تأهيل مهني", "ALPHABETISATION - QUALIFICATION PROFESSIONNELLE"],
    [12, "المؤسسات الخاصة المعتمدة", "ECOLES PRIVEES"],
    [13, "فرع منتدب", "SECTION DETACHEE"],
    [14, "فرع في الوسط الريفي", "SECTION MILIEU RURALE"],
    [15, "المعاقون حركياً", "HANDICAPES MOTEURS"],
    [16, "المعاقون سمعياً", "HANDICAPES_AUDITIFS"],
    [17, "المعاقون بصرياً", "HANDICAPES_VISUELS"],
    [18, "عن بعد تكوين تعاقدي", "F A D FORMATION CONVENTIONNEE"],
    [19, "التكوين المهني لإعادة التكييف", "Formation de Réadaptation Professionnelle"],
    [20, "التكوين حسب الطلب", "FORMATION A LA CARTE"],
    [21, "عن بعد", "A distance"],
    [22, "تكوين المستفيدين من منحة البطالة", "FORMATION BENEFICIAIRE ALLOCATION CHOMAGE"],
    [23, "المترشحون الأحرار", "Candidat Libre"]
  ];

  // Verified specialty codes from https://library.takwin.dz/
  const VERIFIED_SAMPLES = [
    { code: "BTP0707", name: "التدفئة المركزية", branch: "البناء والأشغال العمومية", docs: "PE, RAP, RC, مخطط التجهيزات" },
    { code: "TAV0702", name: "تقنيات استغلال تجهيزات السمعي البصري", branch: "تقنيات السمعي البصري", docs: "PE, RAP, RC, مخطط التجهيزات" },
    { code: "INT1205", name: "إعلام آلي التسيير", branch: "إعلام آلي - الرقمنة - الاتصالات", docs: "PE, RAP, RC, مخطط التجهيزات" },
    { code: "INT0705", name: "إدارة وأمن شبكات المعلوماتية", branch: "إعلام آلي - الرقمنة - الاتصالات", docs: "PE, RAP, RC, مخطط التجهيزات" },
    { code: "INT0703", name: "إعلام آلي / خيار: قاعدة المعطيات", branch: "إعلام آلي - الرقمنة - الاتصالات", docs: "PE, RAP, RC, مخطط التجهيزات" }
  ];

  function loadCustom() {
    try { return JSON.parse(localStorage.getItem(CUSTOM_SPEC_KEY) || "[]"); } catch (_) { return []; }
  }
  function saveCustom(arr) {
    try { localStorage.setItem(CUSTOM_SPEC_KEY, JSON.stringify(arr)); } catch (_) {}
  }

  window.v84AddSpecialtyLocal = () => {
    const code = (document.getElementById("v84-sp-code")?.value || "").trim().toUpperCase();
    const name = (document.getElementById("v84-sp-name")?.value || "").trim();
    const branch = (document.getElementById("v84-sp-branch")?.value || "").trim();
    if (!name) return;
    const list = loadCustom();
    list.unshift({ code: code || "LOCAL", name, branch: branch || "مضاف محلياً", docs: "مضاف من طرف المستخدم" });
    saveCustom(list);
    window.openV84RnfcTakwinModal();
  };

  window.v84ImportExcelCsv = async (inputEl) => {
    const file = inputEl && inputEl.files && inputEl.files[0];
    const st = document.getElementById("v84-status");
    if (!file) return;
    try {
      let rows = [];
      if (/\.xlsx?$/i.test(file.name)) {
        const XLSX = (typeof v77EnsureSheetJs === "function") ? await v77EnsureSheetJs() : window.XLSX;
        if (!XLSX) throw new Error("مكتبة Excel المحلية غير محمّلة.");
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
      } else {
        const txt = await file.text();
        rows = txt.split(/\r?\n/).map(l => l.split(/[;,|\t]/).map(c => c.replace(/^"|"$/g, "").trim()));
      }
      const list = loadCustom();
      let added = 0;
      rows.slice(1).forEach(r => {
        const code = String(r[0] || "").trim();
        const name = String(r[1] || r[0] || "").trim();
        const branch = String(r[2] || "").trim();
        if (name && name.length >= 2 && !list.some(x => x.name === name && x.code === code)) {
          list.push({ code: code || "IMP", name, branch: branch || "مستورد من ملف", docs: file.name });
          added++;
        }
      });
      saveCustom(list);
      if (st) st.textContent = `✅ تم استيراد ${added} تخصص إلى قاعدة غاما المحلية دون إنترنت.`;
      window.openV84RnfcTakwinModal();
    } catch (e) {
      if (st) st.textContent = "❌ تعذّر الاستيراد: " + (e.message || e);
    } finally {
      inputEl.value = "";
    }
  };

  window.v84FilterModes = () => {
    const q = (document.getElementById("v84-search")?.value || "").trim().toLowerCase();
    const box = document.getElementById("v84-modes-list");
    if (!box) return;
    const filtered = TAKWIN_MODES.filter(([, ar, fr]) => !q || (ar + " " + fr).toLowerCase().includes(q));
    box.innerHTML = filtered.map(([id, ar, fr]) =>
      `<div class="rounded-xl bg-[#070b14] border border-white/10 px-2.5 py-1.5 text-[10.5px] flex justify-between gap-2">
        <span class="font-bold text-white">${id}. ${esc(ar)}</span>
        <span class="text-slate-400 text-[9.5px]" dir="ltr">${esc(fr)}</span>
      </div>`
    ).join("") || '<div class="text-slate-400 text-[11px]">لا يوجد نمط مطابق.</div>';
  };

  window.openV84RnfcTakwinModal = () => {
    let m = document.getElementById("v84-rnfc-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v84-rnfc-modal";
      m.className = "fixed inset-0 z-[10115] bg-[#04070d]/92 backdrop-blur-lg flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    const allSpecs = [...loadCustom(), ...VERIFIED_SAMPLES];
    m.innerHTML = `
      <div class="w-full max-w-4xl max-h-[93vh] overflow-y-auto rounded-3xl bg-[#070b14] border border-[#e5b869]/45 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <div class="text-base font-extrabold text-[#e5b869]">🎓 مركز التخصصات الرسمي: RNFC ومنصة تكوين (V84)</div>
            <div class="text-[10.5px] text-slate-400">المرجع الوطني للتكوين والكفاءات (rnfc.dz) + أنماط ومكتبة منصة تكوين (takwin.dz)</div>
          </div>
          <button type="button" onclick="document.getElementById('v84-rnfc-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>
        <div class="p-4 space-y-3 text-xs text-slate-200">
          <!-- Verified KPI Bar -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div class="rounded-xl bg-[#0e1627] border border-white/10 p-2.5"><div class="text-[10px] text-slate-400">القطاعات المهنية</div><div class="text-lg font-black text-[#e5b869]">${RNFC_KPIS.sectors}</div></div>
            <div class="rounded-xl bg-[#0e1627] border border-white/10 p-2.5"><div class="text-[10px] text-slate-400">تخصصات معتمدة</div><div class="text-lg font-black text-sky-300">${RNFC_KPIS.specialties}</div></div>
            <div class="rounded-xl bg-[#0e1627] border border-white/10 p-2.5"><div class="text-[10px] text-slate-400">مجموعات الكفاءات</div><div class="text-lg font-black text-white">${RNFC_KPIS.compUnits}</div></div>
            <div class="rounded-xl bg-[#0e1627] border border-white/10 p-2.5"><div class="text-[10px] text-slate-400">كفاءات مهنية</div><div class="text-lg font-black text-emerald-300">${RNFC_KPIS.competencies}</div></div>
          </div>

          <!-- Official Direct Links -->
          <div class="flex flex-wrap gap-1.5 text-[10.5px]">
            <a href="https://rnfc.dz/secteurs" target="_blank" rel="noopener noreferrer" class="px-3 py-1 rounded-full bg-[#e5b869]/15 border border-[#e5b869]/40 text-[#e5b869] font-bold">🌐 قطاعات RNFC</a>
            <a href="https://rnfc.takwin.dz/" target="_blank" rel="noopener noreferrer" class="px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-200 font-bold">🔗 بوابة RNFC تكوين</a>
            <a href="https://library.takwin.dz/" target="_blank" rel="noopener noreferrer" class="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 font-bold">📚 مكتبة البرامج (RAP/RC/PE)</a>
            <a href="https://takwin.dz/Modeformationtableinfo" target="_blank" rel="noopener noreferrer" class="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-slate-200 font-bold">📋 أنماط التكوين (23)</a>
          </div>

          <!-- Sectors & Verified Programs -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div class="rounded-2xl bg-[#0e1627] border border-white/10 p-3 space-y-2">
              <div class="font-extrabold text-[#e5b869]">🏭 أبرز القطاعات المهنية (RNFC)</div>
              <div class="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto">
                ${RNFC_SECTORS.map(s => `<div class="rounded-lg bg-[#070b14] border border-white/10 px-2.5 py-1.5 flex justify-between text-[10.5px]"><span class="font-bold text-white">${esc(s.name)}</span><span class="text-sky-300">${esc(s.fields)}</span></div>`).join("")}
              </div>
              <div class="text-[10px] text-slate-400 leading-5">مكونات كل برنامج تكوين في مكتبة تكوين: <b>RAP</b> (مرجع النشاطات)، <b>RC</b> (مرجع التصديق)، <b>PE</b> (برنامج الدراسات)، <b>RES</b> (التقييم الجزائي)، و<b>مخطط التجهيزات</b>.</div>
            </div>

            <div class="rounded-2xl bg-[#0e1627] border border-white/10 p-3 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold text-emerald-300">⚙️ أنماط التكوين الرسمية (23 نمطاً)</span>
                <input id="v84-search" oninput="v84FilterModes()" placeholder="تصفية…" class="w-28 rounded-lg bg-[#070b14] border border-white/15 px-2 py-1 text-[10px] text-white"/>
              </div>
              <div id="v84-modes-list" class="space-y-1.5 max-h-60 overflow-y-auto"></div>
            </div>
          </div>

          <!-- Verified Samples + Local Importer -->
          <div class="rounded-2xl bg-[#0e1627] border border-[#e5b869]/30 p-3.5 space-y-2">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <span class="font-extrabold text-[#e5b869]">📑 قاعدة التخصصات المدمجة محلياً (${allSpecs.length} تخصصاً)</span>
              <label class="px-3 py-1 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold text-[10.5px] cursor-pointer">
                📥 استيراد Excel / CSV للتخصصات
                <input type="file" accept=".xlsx,.xls,.csv,.txt" class="hidden" onchange="v84ImportExcelCsv(this)"/>
              </label>
            </div>
            <div class="flex gap-2 flex-wrap">
              <input id="v84-sp-code" placeholder="الرمز (مثل INT0705)" class="w-32 rounded-lg bg-[#070b14] border border-white/15 px-2 py-1 text-[10.5px] text-white"/>
              <input id="v84-sp-name" placeholder="اسم التخصص" class="flex-1 min-w-[160px] rounded-lg bg-[#070b14] border border-white/15 px-2 py-1 text-[10.5px] text-white"/>
              <input id="v84-sp-branch" placeholder="الشعبة المهنية" class="w-40 rounded-lg bg-[#070b14] border border-white/15 px-2 py-1 text-[10.5px] text-white"/>
              <button type="button" onclick="v84AddSpecialtyLocal()" class="px-3 py-1 rounded-lg bg-[#e5b869] text-[#070b14] font-extrabold text-[10.5px]">➕ إضافة</button>
            </div>
            <div id="v84-status" class="text-[10.5px] text-amber-200"></div>
            <div class="max-h-48 overflow-y-auto">
              <table class="w-full text-[10.5px] border-collapse">
                <thead><tr class="text-slate-400 border-b border-white/10"><th class="p-1.5 text-right">الرمز</th><th class="p-1.5 text-right">التخصص</th><th class="p-1.5 text-right">الشعبة</th><th class="p-1.5 text-right">الوثائق</th></tr></thead>
                <tbody>
                  ${allSpecs.map(s => `<tr class="border-b border-white/5"><td class="p-1.5 font-mono text-[#e5b869]">${esc(s.code)}</td><td class="p-1.5 font-bold">${esc(s.name)}</td><td class="p-1.5 text-slate-300">${esc(s.branch)}</td><td class="p-1.5 text-emerald-300">${esc(s.docs)}</td></tr>`).join("")}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
    m.classList.remove("hidden");
    window.v84FilterModes();
  };

  // Hook into V73 Radial Brain & Voice Commands
  const hook = () => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v84BrainHooked) {
      window.__v84BrainHooked = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v84) {
          strip.dataset.v84 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('legal','openV84RnfcTakwinModal')" class="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/55 text-[10.5px] text-sky-200 font-extrabold">🎓 RNFC وتكوين (V84)</button>`);
        }
      };
    }
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v84VoiceHooked) {
      window.__v84VoiceHooked = true;
      const origCmd = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (rawCmd) {
        const cmd = String(rawCmd || "").trim();
        if (/rnfc|مرجع وطني|أنماط التكوين|انماط التكوين|مكتبة التكوين|تخصصات تكوين/.test(cmd)) {
          window.openV84RnfcTakwinModal();
          if (typeof voiceEmpSay === "function") voiceEmpSay("فتحتُ لك مركز التخصصات الرسمي لمنصة تكوين والمرجع الوطني للكفاءات يا خالد.", false);
          return;
        }
        return origCmd(cmd);
      };
    }
  };
  setTimeout(hook, 650);
})();
