/* Gamma V96 — Unified All-Apps AI Hub inside Gamma Core (38 real verified apps V56–V110) */
(() => {
  "use strict";

  const APPS = [
    // AI & Brain Core
    { cat: "ai", icon: "🧠", title: "نواة غاما الشعاعية", ver: "V73", fn: "openV73RadialBrainModal", desc: "المركز الشعاعي المتكامل للأطراف" },
    { cat: "ai", icon: "⌘", title: "مركز أوامر غاما", ver: "V68", fn: "openV68GammaCoreModal", desc: "بحث وتشغيل موحّد لكل الأدوات" },
    { cat: "ai", icon: "🧩", title: "مدمج الـ 81 أداة ذكاء اصطناعي", ver: "V69–V71", fn: "openV69OmniBlenderModal", desc: "توجيه ذكي عبر 81 أداة في 12 مجالاً" },
    { cat: "ai", icon: "⚡", title: "العقل المستقل (بدون مفتاح)", ver: "V75", fn: "openV75IndependentModal", desc: "تفكير وحساب محلي 100% + دستور غاما" },
    { cat: "ai", icon: "🔌", title: "موصل المزوّدين المتعدد", ver: "V72", fn: "openV72ConnectorModal", desc: "Gemini / OpenAI / DeepSeek / Ollama / Webhook" },
    { cat: "ai", icon: "🎙️", title: "المتكلّم الذكي (7 طبقات)", ver: "V61", fn: "openV61SpeakerModal", desc: "6 شخصيات و4 مستويات ذاكرة" },
    { cat: "ai", icon: "🔊", title: "إعدادات الصوت العربي المزدوج", ver: "V56/V82", fn: "openV56VoiceSettingsModal", desc: "صوت محلي + بث عربي تلقائي احتياطي" },

    // Living Sector, Oracle & Analytics
                    { cat: "ai", icon: "🧠", title: "غاما × ضمير — المساعد الحي", ver: "V110", fn: "openV110GammaMindModal", desc: "4 ذاكرات حيّة · 6 شخصيات · كشف مشاعر · 11 نصاً قانونياً JORADP · صدق لا أعلم" },
    { cat: "mgmt", icon: "🏦", title: "نواة التسيير المترابطة (ERP)", ver: "V110", fn: "openV110ErpModal", desc: "متربصون · منح · أجور · ميزانية · تجهيزات · مواد + سجل تتبع وتشفير AES-GCM" },
    { cat: "ai", icon: "🌐", title: "كتالوج RNFC وتكوين + السحابة", ver: "V105", fn: "openV104CatalogModal", desc: "183 عرضاً لتيارت + 678 تخصصاً وطنياً (فيفري 2027) + تصدير CSV ومزامنة سحابية" },
    { cat: "ai", icon: "✨", title: "ملخّص القيادة الموحّد", ver: "V103", fn: "openV103BriefingModal", desc: "تقرير تنفيذي حيّ يجمع V100–V102 + نطق صوتي وتنزيل HTML" },
    { cat: "intel", icon: "🛫", title: "الطيار الآلي الأسبوعي", ver: "V102", fn: "v103GoTab('dashboard')", desc: "خطة أسبوع مرتبة بالأولوية + مكاسب سريعة + رسائل رسمية" },
    { cat: "sec", icon: "🩺", title: "طبيب البيانات (تنظيف آمن)", ver: "V101", fn: "v103GoTab('settings')", desc: "فحص التكرار والساعات الشاذة والأسماء + لقطة أمان وتراجع" },
    { cat: "intel", icon: "⏳", title: "آلة الزمن (مقارنة اللقطات)", ver: "V100", fn: "v103GoTab('settings')", desc: "مقارنة أي لقطة محفوظة بالوضع الحالي + تصدير CSV" },
    { cat: "sec", icon: "🩺", title: "صندوق الأعطال وتشخيص النظام", ver: "V99.4", fn: "openV994HealthModal", desc: "تنزيل تقرير تشخيص JSON + تتبع النسخ الاحتياطي والأعطال" },
    { cat: "intel", icon: "🎯", title: "تحليل العجز حسب التخصص", ver: "V99.3", fn: "openV993SpecialtyGaps", desc: "كشف الفارق ونسبة الإنجاز لكل تخصص + تصدير CSV" },
    { cat: "ai", icon: "⌘", title: "البحث والأوامر الشاملة (Ctrl+K)", ver: "V99.3", fn: "v993OpenCommandPalette", desc: "بحث فوري عبر 35 مؤسسة والأساتذة والجرائد الرسمية" },
    { cat: "intel", icon: "🏛️", title: "المرصد PRO (غرفة القيادة)", ver: "V99.3", fn: "v98OpenObservatory", desc: "كريستالات + أمثلية جينية مدمجة + تراجع آمن + تنبؤ 180 يوم" },
    { cat: "intel", icon: "🧬", title: "رئيس الديوان (أمثلية جينية)", ver: "V97", fn: "v97OpenGA", desc: "خوارزمية جينية لأفضل توزيع أساتذة + تراجع آمن" },
    { cat: "intel", icon: "🔮", title: "العرّاف (مونت كارلو 180 يوم)", ver: "V95", fn: "v95OpenOracle", desc: "توقّع المسار ومقارنة 5 سيناريوهات قرار" },
    { cat: "intel", icon: "🧪", title: "عقل القطاع (تدقيق عصبي)", ver: "V94", fn: "v94OpenAudit", desc: "كشف العجز Z-Score والتكرار والتخصصات الحرجة" },
    { cat: "intel", icon: "💓", title: "نبض القطاع الموحّد", ver: "V93", fn: "v92OpenEcg", desc: "قلب نابض + مدار حي + شريط ECG + صوت" },
    { cat: "intel", icon: "🌌", title: "القطاع الحي (3 تخطيطات)", ver: "V91", fn: "v91OpenOrganism", desc: "مدار ذهبي · حلقات الصحة · شبكة عصبية" },
    { cat: "intel", icon: "📡", title: "رادار المخاطر وجودة البيانات", ver: "V79", fn: "openV79RadarModal", desc: "خريطة حرارية لـ 35 مؤسسة وفحص الجودة" },
    { cat: "intel", icon: "📐", title: "مختبر التحليل والمصفوفات", ver: "V67", fn: "openV67AnalysisLabModal", desc: "بيرسون · انحدار خطي · IQR · تصدير .m/.py/.R" },

    // Cloud, RNFC & Legal
    { cat: "cloud", icon: "☁️", title: "البحث السحابي الموحّد", ver: "V85", fn: "openV85CloudSearchModal", desc: "رفع/سحب وبحث موحّد داخل Firestore" },
    { cat: "cloud", icon: "🎓", title: "منصة RNFC وتكوين", ver: "V84", fn: "openV84RnfcTakwinModal", desc: "16 قطاعاً · 23 نمط تكوين · استيراد Excel/CSV" },
    { cat: "cloud", icon: "👑", title: "الضمير القانوني أوميغا", ver: "V90", fn: "openV90OmegaSuite", desc: "تدقيق ساعات · استعلام قانوني · مراسلات" },
    { cat: "cloud", icon: "🧬", title: "تشريح غاما وخريطة النظام", ver: "V64", fn: "openV64ArchitectureModal", desc: "العمود الفقري والأعصاب والأطراف والمناعة" },

    // Operations & Links
    { cat: "ops", icon: "✉️", title: "الجناح الإبداعي والمراسلات", ver: "V80", fn: "openV80CreativeSuiteModal", desc: "موجز صباحي · محاكي What-If · مراسلات A4/Word" },
    { cat: "ops", icon: "⏱️", title: "الروابط المؤقتة (2–3 ساعات)", ver: "V88", fn: "openV88TempLinksModal", desc: "إنشاء · عدّاد تنازلي · حذف فوري · تغيير الرابط" },
    { cat: "ops", icon: "📨", title: "سحب أساتذة البوابة", ver: "V81/V87", fn: "openV81PortalFixModal", desc: "سحب مباشر من portal_submissions إلى القائمة" },
    { cat: "ops", icon: "👥", title: "التخصصات والأفواج والمتربصون", ver: "V78", fn: "openV78CohortsModal", desc: "قاعدة علائقية وتنبيهات المقاعد ونهاية التكوين" },
    { cat: "ops", icon: "📋", title: "العمليات والمهام (Kanban)", ver: "V77", fn: "openV77OpsModal", desc: "لوحة مهام · قفل PIN · تصدير سجل SHA-256" },

    // Security & Crypto
    { cat: "sec", icon: "🛡️", title: "درع الأمان والتباين الفائق", ver: "V86", fn: "openV86SecurityModal", desc: "CSP · حارس خطوط حيّ · نسخ قواعد Firestore" },
    { cat: "sec", icon: "🐝", title: "جدار الحماية السداسي", ver: "V74", fn: "openV74HoneycombFirewallModal", desc: "7 خلايا نحل مترابطة ومؤشر أمان لحظي" },
    { cat: "sec", icon: "🪞", title: "قاعة المرايا وخداع السراب", ver: "V66", fn: "openV66MirrorsModal", desc: "تمويه 16/64/128/256 مرآة ومصائد Canary" },
    { cat: "sec", icon: "🔐", title: "خزنة التشفير الصفرية", ver: "V65", fn: "openV65CryptoVaultModal", desc: "AES-256-GCM · 310k PBKDF2 · 12 كلمة استرجاع" }
  ];

  const CATS = [
    ["all", `الكل (${APPS.length})`],
    ["ai", "🤖 الذكاء والنواة"],
    ["intel", "🔮 التنبؤ والتحليل"],
    ["cloud", "☁️ السحابة و RNFC"],
    ["ops", "📋 الإدارة والروابط"],
    ["sec", "🛡️ الأمان والتشفير"]
  ];

  let curCat = "all";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const normAr = s => String(s ?? "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase().trim();

  window.v96LaunchApp = (fnName) => {
    const m = document.getElementById("v96-hub-modal");
    if (m) m.classList.add("hidden");
    const fn = window[fnName];
    if (typeof fn === "function") {
      fn();
    } else if (typeof showToast === "function") {
      showToast(`الوحدة (${fnName}) غير متاحة في هذه الصفحة حالياً.`, "warning");
    }
  };

  window.v96SetCat = (c) => { curCat = c; window.v96RenderHub(); };

  window.v96RenderHub = () => {
    const q = normAr(document.getElementById("v96-q")?.value || "");
    const tabs = document.getElementById("v96-tabs");
    const grid = document.getElementById("v96-grid");
    if (tabs) {
      tabs.innerHTML = CATS.map(([k, lbl]) => `
        <button type="button" onclick="v96SetCat('${k}')" style="padding:5px 11px;border-radius:999px;font-size:11px;font-weight:800;cursor:pointer;border:1px solid ${curCat === k ? "#e5b869" : "rgba(255,255,255,0.14)"};background:${curCat === k ? "#e5b869" : "#0c1322"};color:${curCat === k ? "#060911" : "#e2e8f0"}">${lbl}</button>
      `).join("");
    }
    if (!grid) return;
    const items = APPS.filter(a => {
      if (curCat !== "all" && a.cat !== curCat) return false;
      if (!q) return true;
      return normAr(`${a.title} ${a.desc} ${a.ver}`).includes(q);
    });
    if (!items.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:24px;color:#94a3b8;font-size:12px">لا توجد تطبيقات مطابقة لبحثك.</div>`;
      return;
    }
    grid.innerHTML = items.map(a => `
      <button type="button" onclick="v96LaunchApp('${esc(a.fn)}')" style="text-align:right;padding:12px;border-radius:16px;background:#0c1322;border:1px solid rgba(229,184,105,0.22);cursor:pointer;transition:transform .12s,border-color .15s;color:#f8fafc">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
          <span style="font-size:18px">${a.icon}</span>
          <span style="font-size:9.5px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(229,184,105,0.14);border:1px solid rgba(229,184,105,0.35);color:#f5d694">${esc(a.ver)}</span>
        </div>
        <div style="font-size:12px;font-weight:800;color:#ffffff;margin-bottom:3px">${esc(a.title)}</div>
        <div style="font-size:10.5px;color:#cbd5e1;line-height:1.45">${esc(a.desc)}</div>
      </button>
    `).join("");
  };

  window.openV96AllAppsHub = () => {
    let m = document.getElementById("v96-hub-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v96-hub-modal";
      m.className = "fixed inset-0 z-[10320] bg-[#04070d]/95 backdrop-blur-xl flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    m.innerHTML = `
      <div class="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#060911] border border-[#e5b869]/55 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-gradient-to-l from-[#e5b869]/15 to-transparent">
          <div>
            <div class="text-base font-extrabold text-[#f5d694]">🧠 نواة غاما الموحّدة — جميع تطبيقات الذكاء والنظام (V96)</div>
            <div class="text-[10.5px] text-slate-300">38 تطبيقاً مدمجاً (من V56 إلى V110) • جاهزة للتشغيل بضغطة واحدة</div>
          </div>
          <button type="button" onclick="document.getElementById('v96-hub-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>
        <div class="p-4 space-y-3">
          <input id="v96-q" oninput="v96RenderHub()" placeholder="ابحث داخل تطبيقات غاما: عراف، سحابة، RNFC، تشفير، روابط، نبض، صوت..." class="w-full rounded-2xl bg-[#0c1322] border border-[#e5b869]/35 px-4 py-2.5 text-xs text-white"/>
          <div id="v96-tabs" class="flex flex-wrap gap-1.5"></div>
          <div id="v96-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"></div>
        </div>
      </div>
    `;
    m.classList.remove("hidden");
    window.v96RenderHub();
  };

  setTimeout(() => {
    // Inject prominent hub button right inside V73 Radial Brain Modal
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v96BrainHook) {
      window.__v96BrainHook = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v96) {
          strip.dataset.v96 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="openV96AllAppsHub()" class="px-3.5 py-1.5 rounded-xl bg-[#e5b869] text-[#060911] text-[10.5px] font-extrabold shadow-lg">🧩 كل التطبيقات (${APPS.length})</button>`);
        }
      };
    }
    // Voice command support
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v96VoiceHook) {
      window.__v96VoiceHook = true;
      const orig = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (raw) {
        if (/كل التطبيقات|جميع التطبيقات|مركز التطبيقات|كل ادوات غاما|كل أدوات غاما/.test(String(raw || ""))) {
          window.openV96AllAppsHub();
          if (typeof voiceEmpSay === "function") voiceEmpSay(`فتحتُ لك مركز نواة غاما ويضم ${APPS.length} تطبيقاً يا خالد.`, false);
          return;
        }
        return orig(raw);
      };
    }
  }, 1350);
})();
