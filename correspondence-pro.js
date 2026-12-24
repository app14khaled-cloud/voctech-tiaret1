/* VOCTECH TIARET OS V170 — Pro Correspondence Studio (استوديو المراسلات الاحترافي) */
(function () {
  "use strict";

  const ARCHIVE_KEY = "tiaret_os_v170_correspondence_archive";
  const SEQ_KEY = "tiaret_os_v170_correspondence_seq";

  const TEMPLATES = {
    inquiry: {
      label: "استفسار إداري رسمي",
      subj: "طلب توضيح إداري حول ملف تربوي",
      body: "يشرفني أن ألتمس منكم موافاتنا بالتوضيحات اللازمة والوثائق الثبوتية المتعلقة بالمسألة المشار إليها في الموضوع، وذلك في أجل أقصاه خمسة (05) أيام عمل من تاريخ استلام هذه المراسلة.\n\nتقبلوا فائق التقدير والاحترام."
    },
    deficit: {
      label: "إشعار بعجز بيداغوجي",
      subj: "إشعار بعجز بيداغوجي ومقترحات معالجة — دورة فيفري 2027",
      body: "نحيطكم علماً بتسجيل عجز في التأطير البيداغوجي ضمن التخصصات المبرمجة لدورة فيفري 2027، بناءً على المعطيات المحيّنة لعدد المتربصين والحجم الساعي الأسبوعي.\n\nيرجى موافاتنا بمقترحاتكم العملية لتغطية هذا العجز (إعادة توزيع الحجم الساعي، الساعات الإضافية، أو التعاقد) قبل نهاية الأسبوع الجاري."
    },
    general: {
      label: "مراسلة إدارية عامة",
      subj: "مراسلة إدارية",
      body: "يسرني أن أبلغكم بما يلي:\n\n[اكتب هنا نص المراسلة بوضوح وإيجاز]\n\nمع خالص عبارات التقدير والاحترام."
    },
    minutes: {
      label: "محضر اجتماع وتكليف",
      subj: "محضر اجتماع تنسيقي وتوزيع المهام",
      body: "بتاريخ اليوم، انعقد اجتماع تنسيقي بمقر المؤسسة بحضور المعنيين، وقد تضمّن جدول الأعمال النقاط الآتية:\n1. تقييم جاهزية عروض دورة فيفري 2027.\n2. ضبط رزنامة التسجيلات والتوجيه البيداغوجي.\n3. توزيع المهام والآجال الزمنية.\n\nتُعتمد التوصيات المذكورة أعلاه ويُكلّف كل طرف بتنفيذ ما يخصه في الأجل المحدد."
    },
    summons: {
      label: "استدعاء رسمي لاجتماع أو لجنة",
      subj: "استدعاء لحضور اجتماع عمل تنسيقي",
      body: "يشرفني دعوتكم لحضور اجتماع العمل التنسيقي المقرر عقده يوم [التاريخ] على الساعة [الساعة] بمقر المؤسسة، لمناقشة جدول الأعمال الآتي:\n- متابعة ملفات دورة فيفري 2027.\n- دراسة المقترحات والتقارير الميدانية.\n\nحضوركم ضروري، وفي حالة تعذّر الحضور يرجى إشعارنا مسبقاً وتكليف من ينوب عنكم."
    },
    memo: {
      label: "مذكرة مصلحة داخلية",
      subj: "مذكرة مصلحة — تنظيم سير العمل",
      body: "يُنهى إلى علم جميع المستخدمين والأساتذة المعنيين أنه تقرر تطبيق الترتيبات التنظيمية الآتية ابتداءً من تاريخه:\n1. الالتزام الصارم بالحضور والانضباط الإداري والبيداغوجي.\n2. تحيين السجلات والوثائق الدورية في آجالها المحددة.\n3. إيداع التقارير الأسبوعية لدى الأمانة قبل نهاية دوام يوم الخميس.\n\nيُعمل بمضمون هذه المذكرة فور صدورها."
    },
    new_specialty: {
      label: "إشعار بفتح تخصص جديد",
      subj: "إشعار بفتح تخصص جديد — دورة فيفري 2027",
      body: "بناءً على دراسة احتياجات المحيط الاقتصادي والاجتماعي وتوفّر التجهيزات والتأطير اللازمين، نُعلمكم ببرمجة فتح التخصص الآتي:\n- رمز التخصص: [الرمز]\n- التسمية: [اسم التخصص]\n- نمط التكوين: [حضوري / تمهين / تأهيلي]\n- عدد المناصب المبرمجة: [العدد]\n\nيرجى اتخاذ التدابير الإدارية والإعلامية اللازمة لاستقبال المترشحين."
    },
    workshop_req: {
      label: "طلب استغلال ورشة أو قاعة",
      subj: "طلب ترخيص لاستغلال ورشة / قاعة بيداغوجية",
      body: "يشرفني أن ألتمس منكم الترخيص لنا باستغلال [اسم الورشة أو القاعة] خلال الفترة الممتدة من [تاريخ البداية] إلى [تاريخ النهاية]، وذلك لتأطير حصص تطبيقية لفائدة الفوج [اسم الفوج].\n\nنلتزم بالحفاظ التام على التجهيزات واحترام قواعد الوقاية والأمن والسلامة طوال مدة الاستغلال."
    },
    admin_cert: {
      label: "شهادة إدارية / إثبات وضعية",
      subj: "شهادة إدارية",
      body: "يشهد المسؤول الإداري الموقّع أدناه بأن السيد(ة): [الاسم واللقب الكامل]، المولود(ة) بتاريخ: [تاريخ الميلاد]، شاغل(ة) لمنصب/صفة: [الصفة]، يُمارس(تُمارس) مهامه(ها) بصفة نظامية ضمن مؤسستنا إلى غاية تاريخ تحرير هذه الشهادة.\n\nسُلّمت هذه الشهادة بناءً على طلب المعني(ة) لاستعمالها فيما يسمح به القانون."
    },
    absence_notice: {
      label: "استفسار رسمي عن غياب",
      subj: "طلب تبرير غياب",
      body: "نلفت انتباهكم إلى تسجيل غيابكم غير المبرر يوم/أيام: [التواريخ].\n\nوعليه، يُطلب منكم تقديم تبرير كتابي مرفق بالوثائق الثبوتية عند الاقتضاء في أجل أقصاه ثمانية وأربعون (48) ساعة من تاريخ استلام هذا الإشعار، تحت طائلة اتخاذ الإجراءات التنظيمية المعمول بها."
    },
    handover: {
      label: "محضر تسليم واستلام مهام",
      subj: "محضر تسليم واستلام مهام ووثائق",
      body: "تم بتاريخ اليوم إجراء عملية تسليم واستلام المهام بين:\n- المسلّم: [الاسم والصفة]\n- المستلم: [الاسم والصفة]\n\nوشملت العملية تسليم الملفات الإدارية، والسجلات الرسمية، وقائمة العتاد والوسائل الموضوعة قيد التصرف، وذلك بعد المعاينة والمطابقة والتوقيع."
    },
    followup: {
      label: "مراسلة متابعة تنفيذ",
      subj: "تذكير ومتابعة تنفيذ توصية سابقة",
      body: "تبعاً لمراسلتنا السابقة رقم [الرقم المرجعي] المؤرخة في [التاريخ]، والمتعلقة بالموضوع المذكور أعلاه، أود تذكيركم بأهمية موافاتنا بحالة التقدم في التنفيذ في أقرب الآجال الممكنة، حتى نتمكن من ضبط الحصيلة الدورية وإعداد التقرير النهائي."
    },
    thanks: {
      label: "رسالة شكر وتقدير مهنية",
      subj: "شكر وتقدير",
      body: "يسعدني أن أتقدم إليكم بخالص عبارات الشكر والتقدير نظير جهودكم القيّمة ومبادرتكم الإيجابية وتعاونكم المهني خلال [المناسبة / النشاط]، متمنياً لكم دوام التوفيق والسداد في مهامكم."
    },
    bordereau: {
      label: "حافظة إرسال ملفات (جدول إرسال)",
      subj: "جدول إرسال وثائق وملفات",
      body: "تجدون رفقة هذا الجدول الوثائق والملفات الآتية:\n1. [تعيين الوثيقة الأولى] — العدد: [01] — الملاحظة: للإطلاع / للإجراء.\n2. [تعيين الوثيقة الثانية] — العدد: [01] — الملاحظة: للتصديق والحفظ.\n\nيرجى تأكيد الاستلام وإرجاع النسخة الموقّعة إلى مكتب الأمانة."
    }
  };

  const LEGAL_REFS = [
    { label: "المرسوم 09-93 (القانون الأساسي)", text: "بناءً على المرسوم التنفيذي رقم 09-93 المؤرخ في 22 فبراير 2009 المتضمن القانون الأساسي الخاص بالموظفين المنتمين للأسلاك الخاصة بالتكوين والتعليم المهنيين." },
    { label: "المرسوم 16-282 (تنظيم التكوين)", text: "بناءً على المرسوم التنفيذي رقم 16-282 المؤرخ في 2 نوفمبر 2016 المحدد لنظام التكوين المهني الأولي." },
    { label: "المرسوم 18-162 (التكوين بالتمهين)", text: "بناءً على المرسوم التنفيذي رقم 18-162 المؤرخ في 14 يونيو 2018 المحدد للقواعد المنظمة للتكوين المهني عن طريق التمهين." },
    { label: "المرسوم 24-74 (التحيين التنظيمي)", text: "بناءً على المرسوم التنفيذي رقم 24-74 المؤرخ في 2024 ذي الصلة بالتنظيم والتسيير المعتمد." },
    { label: "القرار 2016-75", text: "بناءً على النص التنظيمي رقم 75 لسنة 2016 الصادر في الجريدة الرسمية." }
  ];

  const PRIORITIES = {
    normal: { label: "عادي", badge: "", color: "#334155" },
    important: { label: "هام", badge: "هام", color: "#b45309" },
    urgent: { label: "عاجل", badge: "عاجل جداً", color: "#b91c1c" },
    confidential: { label: "سري", badge: "سري ومحدود التداول", color: "#6d28d9" }
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function loadArchive() {
    try { return JSON.parse(localStorage.getItem(ARCHIVE_KEY) || "[]"); } catch { return []; }
  }
  function saveArchive(items) {
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(items.slice(0, 150)));
  }
  function getNextSeq() {
    const n = parseInt(localStorage.getItem(SEQ_KEY) || "0", 10) + 1;
    localStorage.setItem(SEQ_KEY, String(n));
    return String(n).padStart(3, "0") + "/تيارت/" + new Date().getFullYear();
  }
  function peekNextSeq() {
    const n = parseInt(localStorage.getItem(SEQ_KEY) || "0", 10) + 1;
    return String(n).padStart(3, "0") + "/تيارت/" + new Date().getFullYear();
  }

  function enhanceSelectOptions() {
    const sel = $("tpl-kind");
    if (!sel) return;
    sel.innerHTML = "";
    Object.entries(TEMPLATES).forEach(([k, v]) => {
      const o = document.createElement("option");
      o.value = k;
      o.textContent = v.label;
      sel.appendChild(o);
    });
    const tag = document.querySelector("#letter-controls-card .card-tag");
    if (tag) tag.textContent = Object.keys(TEMPLATES).length + " TEMPLATES · PRO";
  }

  function collectInstitutions() {
    const list = [];
    const seen = new Set();
    try {
      const src = window.INSTS || window.__v104Insts || [];
      src.forEach((x) => {
        const name = (x.name || x.in || x.n || "").trim();
        if (name && !seen.has(name)) { seen.add(name); list.push(name); }
      });
    } catch {}
    try {
      const offers = (window.__v104Catalog && window.__v104Catalog.tiaretOffers) || [];
      offers.forEach((o) => {
        const name = (o.in || "").trim();
        if (name && !seen.has(name)) { seen.add(name); list.push(name); }
      });
    } catch {}
    return list.sort((a, b) => a.localeCompare(b, "ar"));
  }

  function injectProControls() {
    const card = $("letter-controls-card");
    const bodyEl = $("tpl-body");
    if (!card || !bodyEl || $("cp-pro-panel")) return;

    const panel = document.createElement("div");
    panel.id = "cp-pro-panel";
    panel.style.cssText = "margin:8px 0 10px;padding:10px;border-radius:10px;border:1px solid rgba(56,189,248,.28);background:rgba(15,23,42,.45);display:grid;gap:8px;";

    const insts = collectInstitutions();
    const instOptions = '<option value="">— اختر من مؤسسات تيارت —</option>' +
      insts.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
    const lawOptions = '<option value="">— إدراج مرجع قانوني موثّق —</option>' +
      LEGAL_REFS.map((r, i) => `<option value="${i}">${esc(r.label)}</option>`).join("");

    panel.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <div>
          <label for="cp-dir">نوع السجل</label>
          <select id="cp-dir">
            <option value="صادر">صادر</option>
            <option value="وارد">وارد</option>
          </select>
        </div>
        <div>
          <label for="cp-prio">درجة الأهمية</label>
          <select id="cp-prio">
            <option value="normal">عادي</option>
            <option value="important">هام</option>
            <option value="urgent">عاجل</option>
            <option value="confidential">سري</option>
          </select>
        </div>
      </div>
      <div>
        <label for="cp-inst-pick">اختيار سريع للمؤسسة (${insts.length})</label>
        <select id="cp-inst-pick">${instOptions}</select>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <div>
          <label for="cp-sender">صفة الموقّع (المرسل)</label>
          <input id="cp-sender" type="text" placeholder="مثال: رئيس المصلحة / المدير" />
        </div>
        <div>
          <label for="cp-attach">عدد المرفقات</label>
          <input id="cp-attach" type="text" placeholder="مثال: 02 وثيقة" />
        </div>
      </div>
      <div>
        <label for="cp-cc">نسخة إلى (اختياري)</label>
        <input id="cp-cc" type="text" placeholder="مثال: الأمانة — مصلحة المستخدمين" />
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
        <select id="cp-law-pick" style="flex:1;min-width:160px;">${lawOptions}</select>
        <button type="button" id="cp-auto-ref" style="padding:7px 10px;font-size:.78rem;">🔢 ترقيم آلي</button>
      </div>
    `;

    const refInput = $("tpl-ref");
    refInput.parentNode.insertBefore(panel, bodyEl.previousElementSibling || bodyEl);

    // Extra action buttons under tpl-print
    const actionsRow = $("tpl-print") ? $("tpl-print").parentNode : null;
    if (actionsRow && !$("cp-save-btn")) {
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.id = "cp-save-btn";
      saveBtn.textContent = "💾 حفظ بالسجل";
      actionsRow.appendChild(saveBtn);

      const wordBtn = document.createElement("button");
      wordBtn.type = "button";
      wordBtn.id = "cp-word-btn";
      wordBtn.textContent = "📄 تصدير Word";
      actionsRow.appendChild(wordBtn);

      const waBtn = document.createElement("button");
      waBtn.type = "button";
      waBtn.id = "cp-wa-btn";
      waBtn.textContent = "↗ مشاركة نص";
      actionsRow.appendChild(waBtn);
    }

    // Add Archive card below preview inside #view-laws main.grid
    const grid = document.querySelector("#view-laws main.grid");
    if (grid && !$("cp-archive-card")) {
      const arch = document.createElement("div");
      arch.className = "card col-12";
      arch.id = "cp-archive-card";
      arch.style.gridColumn = "1 / -1";
      arch.innerHTML = `
        <div class="card-head">
          <h3>سجل المراسلات الصادرة والواردة (محفوظ محلياً)</h3>
          <span class="card-tag" id="cp-archive-count">0 سجل</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <input id="cp-arch-search" type="text" placeholder="ابحث بالرقم أو الموضوع أو المؤسسة..." style="flex:1;min-width:180px;" />
          <select id="cp-arch-filter" style="min-width:130px;">
            <option value="all">الكل</option>
            <option value="صادر">صادر فقط</option>
            <option value="وارد">وارد فقط</option>
            <option value="urgent">عاجل فقط</option>
          </select>
          <button type="button" id="cp-arch-csv">⬇ تصدير CSV (Excel)</button>
        </div>
        <div id="cp-arch-list" style="overflow-x:auto;"></div>
      `;
      grid.appendChild(arch);
    }

    // Preview extras (priority badge + attachments + CC + signer)
    const preview = $("a4-preview");
    if (preview && !$("a4-pro-meta")) {
      const badge = document.createElement("div");
      badge.id = "a4-pro-badge";
      badge.style.cssText = "display:none;margin-bottom:8px;padding:3px 10px;border:1.5px solid #b91c1c;color:#b91c1c;font-weight:800;font-size:.82rem;border-radius:4px;width:fit-content;";
      preview.insertBefore(badge, preview.firstChild);

      const foot = document.createElement("div");
      foot.id = "a4-pro-meta";
      foot.style.cssText = "margin-top:18px;display:flex;justify-content:space-between;gap:14px;font-size:.85rem;border-top:1px dashed #cbd5e1;padding-top:10px;";
      foot.innerHTML = `<div id="a4-pro-left"></div><div id="a4-pro-right" style="text-align:center;font-weight:700;"></div>`;
      preview.appendChild(foot);
    }
  }

  function updateProPreview() {
    const prioKey = ($("cp-prio") && $("cp-prio").value) || "normal";
    const prio = PRIORITIES[prioKey] || PRIORITIES.normal;
    const badge = $("a4-pro-badge");
    if (badge) {
      if (prio.badge) {
        badge.textContent = prio.badge;
        badge.style.display = "inline-block";
        badge.style.color = prio.color;
        badge.style.borderColor = prio.color;
      } else {
        badge.style.display = "none";
      }
    }
    const left = $("a4-pro-left");
    const right = $("a4-pro-right");
    const attach = ($("cp-attach") && $("cp-attach").value.trim()) || "";
    const cc = ($("cp-cc") && $("cp-cc").value.trim()) || "";
    const sender = ($("cp-sender") && $("cp-sender").value.trim()) || "الإمضاء والختم";
    if (left) {
      const lines = [];
      if (attach) lines.push("<div><b>المرفقات:</b> " + esc(attach) + "</div>");
      if (cc) lines.push("<div><b>نسخة إلى:</b> " + esc(cc) + "</div>");
      left.innerHTML = lines.join("");
    }
    if (right) {
      right.textContent = sender;
    }
    // Sync standard preview fields too
    const refVal = ($("tpl-ref") && $("tpl-ref").value.trim()) || peekNextSeq();
    const instVal = ($("tpl-inst") && $("tpl-inst").value.trim()) || "مؤسسة التكوين المهني — تيارت";
    const subjVal = ($("tpl-subj") && $("tpl-subj").value.trim()) || "مراسلة رسمية";
    const bodyVal = ($("tpl-body") && $("tpl-body").value) || "";
    if ($("a4-ref-txt")) $("a4-ref-txt").textContent = "الرقم: " + refVal;
    if ($("a4-date-txt")) $("a4-date-txt").textContent = "تيارت في: " + new Date().toLocaleDateString("ar-DZ");
    if ($("a4-to-txt")) $("a4-to-txt").textContent = "إلى السيد(ة): " + instVal;
    if ($("a4-subj-txt")) $("a4-subj-txt").textContent = "الموضوع: " + subjVal;
    if ($("a4-body-txt")) $("a4-body-txt").textContent = bodyVal;
  }

  function exportWordDoc() {
    const head = ($("a4-custom-head") && $("a4-custom-head").textContent.trim()) || "";
    const ref = ($("a4-ref-txt") && $("a4-ref-txt").textContent) || "";
    const date = ($("a4-date-txt") && $("a4-date-txt").textContent) || "";
    const to = ($("a4-to-txt") && $("a4-to-txt").textContent) || "";
    const subj = ($("a4-subj-txt") && $("a4-subj-txt").textContent) || "";
    const body = ($("tpl-body") && $("tpl-body").value) || "";
    const attach = ($("cp-attach") && $("cp-attach").value.trim()) || "";
    const cc = ($("cp-cc") && $("cp-cc").value.trim()) || "";
    const sender = ($("cp-sender") && $("cp-sender").value.trim()) || "الإمضاء والختم";
    const prio = PRIORITIES[($("cp-prio") && $("cp-prio").value) || "normal"] || PRIORITIES.normal;

    const docHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>
      body{font-family:Arial,'Traditional Arabic',sans-serif;direction:rtl;margin:28px;color:#0f172a;line-height:1.85;font-size:14pt;}
      .head{text-align:center;font-weight:bold;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:16px;}
      .meta{display:flex;justify-content:space-between;margin-bottom:16px;font-size:12pt;}
      .badge{display:inline-block;padding:2px 10px;border:1.5px solid ${prio.color};color:${prio.color};font-weight:bold;font-size:11pt;margin-bottom:10px;}
      .subj{font-weight:bold;text-decoration:underline;margin:12px 0 18px;}
      .body{white-space:pre-wrap;min-height:240px;}
      .foot{margin-top:34px;width:100%;border-top:1px dashed #94a3b8;padding-top:10px;font-size:11pt;}
    </style></head><body>
      ${head ? `<div class="head">${esc(head)}</div>` : ""}
      ${prio.badge ? `<div class="badge">${esc(prio.badge)}</div>` : ""}
      <table style="width:100%;margin-bottom:14px;font-size:12pt;"><tr><td>${esc(ref)}</td><td style="text-align:left">${esc(date)}</td></tr></table>
      <div><b>${esc(to)}</b></div>
      <div class="subj">${esc(subj)}</div>
      <div class="body">${esc(body)}</div>
      <table class="foot"><tr><td style="vertical-align:top">
        ${attach ? `<div><b>المرفقات:</b> ${esc(attach)}</div>` : ""}
        ${cc ? `<div><b>نسخة إلى:</b> ${esc(cc)}</div>` : ""}
      </td><td style="text-align:center;font-weight:bold;vertical-align:top">${esc(sender)}</td></tr></table>
    </body></html>`;

    const blob = new Blob(["\ufeff" + docHtml], { type: "application/msword;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const safeRef = (ref.replace(/[^\w\u0600-\u06FF-]+/g, "_") || "letter").slice(0, 40);
    a.download = `مراسلة_${safeRef}.doc`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
    if ($("tpl-out")) $("tpl-out").textContent = "✅ تم تصدير المراسلة كملف Word (.doc) جاهز للفتح والطباعة.";
  }

  function renderArchive() {
    const listEl = $("cp-arch-list");
    const cntEl = $("cp-archive-count");
    if (!listEl) return;
    const all = loadArchive();
    if (cntEl) cntEl.textContent = all.length + " سجل";
    const q = (($("cp-arch-search") && $("cp-arch-search").value) || "").trim().toLowerCase();
    const flt = ($("cp-arch-filter") && $("cp-arch-filter").value) || "all";

    const filtered = all.filter((item) => {
      if (flt === "صادر" && item.dir !== "صادر") return false;
      if (flt === "وارد" && item.dir !== "وارد") return false;
      if (flt === "urgent" && item.prio !== "urgent") return false;
      if (!q) return true;
      return [item.ref, item.subj, item.inst, item.dir, item.date].join(" ").toLowerCase().includes(q);
    });

    if (!filtered.length) {
      listEl.innerHTML = '<div style="opacity:.75;padding:10px;font-size:.86rem;">لا توجد مراسلات محفوظة مطابقة حالياً. اضغط «💾 حفظ بالسجل» لحفظ أي مراسلة.</div>';
      return;
    }

    const rows = filtered.map((item) => `
      <tr>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.2);white-space:nowrap;">${esc(item.ref)}</td>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.2);">${esc(item.dir)}</td>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.2);">${esc(item.subj)}</td>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.2);">${esc(item.inst)}</td>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.2);white-space:nowrap;">${esc(item.date)}</td>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.2);white-space:nowrap;">
          <button type="button" data-load-id="${esc(item.id)}" style="padding:4px 8px;font-size:.75rem;">فتح</button>
          <button type="button" data-del-id="${esc(item.id)}" style="padding:4px 8px;font-size:.75rem;">حذف</button>
        </td>
      </tr>
    `).join("");

    listEl.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.82rem;">
      <thead><tr style="text-align:right;opacity:.85;">
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">الرقم</th>
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">النوع</th>
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">الموضوع</th>
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">المؤسسة</th>
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">التاريخ</th>
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">إجراء</th>
      </tr></thead><tbody>${rows}</tbody></table>`;

    listEl.querySelectorAll("[data-load-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = loadArchive().find((x) => x.id === btn.dataset.loadId);
        if (!it) return;
        if ($("tpl-ref")) $("tpl-ref").value = it.ref || "";
        if ($("tpl-inst")) $("tpl-inst").value = it.inst || "";
        if ($("tpl-subj")) $("tpl-subj").value = it.subj || "";
        if ($("tpl-body")) $("tpl-body").value = it.body || "";
        if ($("cp-dir")) $("cp-dir").value = it.dir || "صادر";
        if ($("cp-prio")) $("cp-prio").value = it.prio || "normal";
        if ($("cp-sender")) $("cp-sender").value = it.sender || "";
        if ($("cp-attach")) $("cp-attach").value = it.attach || "";
        if ($("cp-cc")) $("cp-cc").value = it.cc || "";
        updateProPreview();
        if ($("tpl-out")) $("tpl-out").textContent = "✅ تم تحميل المراسلة رقم " + it.ref + " في المعاينة.";
      });
    });
    listEl.querySelectorAll("[data-del-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = loadArchive().filter((x) => x.id !== btn.dataset.delId);
        saveArchive(next);
        renderArchive();
      });
    });
  }

  function exportArchiveCsv() {
    const items = loadArchive();
    if (!items.length) {
      if ($("tpl-out")) $("tpl-out").textContent = "السجل فارغ حالياً — احفظ مراسلة أولاً قبل التصدير.";
      return;
    }
    const header = ["الرقم", "النوع", "الأهمية", "التاريخ", "المؤسسة", "الموضوع", "المرفقات", "نسخة إلى"];
    const escCsv = (v) => '"' + String(v || "").replace(/"/g, '""') + '"';
    const lines = [header.map(escCsv).join(",")].concat(
      items.map((x) => [x.ref, x.dir, (PRIORITIES[x.prio] || PRIORITIES.normal).label, x.date, x.inst, x.subj, x.attach, x.cc].map(escCsv).join(","))
    );
    const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "سجل_المراسلات_تيارت_" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }

  function wireEvents() {
    const sel = $("tpl-kind");
    if (sel) {
      sel.addEventListener("change", () => {
        const t = TEMPLATES[sel.value];
        if (!t) return;
        if ($("tpl-subj")) $("tpl-subj").value = t.subj;
        if ($("tpl-body")) $("tpl-body").value = t.body;
        updateProPreview();
      });
    }
    ["tpl-ref", "tpl-inst", "tpl-subj", "tpl-body", "cp-prio", "cp-sender", "cp-attach", "cp-cc"].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener("input", updateProPreview);
      if (el && el.tagName === "SELECT") el.addEventListener("change", updateProPreview);
    });
    if ($("cp-inst-pick")) {
      $("cp-inst-pick").addEventListener("change", (e) => {
        if (e.target.value && $("tpl-inst")) {
          $("tpl-inst").value = e.target.value;
          updateProPreview();
        }
      });
    }
    if ($("cp-law-pick")) {
      $("cp-law-pick").addEventListener("change", (e) => {
        const idx = e.target.value;
        if (idx === "" || !LEGAL_REFS[idx]) return;
        const body = $("tpl-body");
        if (body) {
          body.value = LEGAL_REFS[idx].text + "\n\n" + body.value;
          updateProPreview();
        }
        e.target.value = "";
      });
    }
    if ($("cp-auto-ref")) {
      $("cp-auto-ref").addEventListener("click", () => {
        if ($("tpl-ref")) $("tpl-ref").value = getNextSeq();
        updateProPreview();
      });
    }
    if ($("cp-save-btn")) {
      $("cp-save-btn").addEventListener("click", () => {
        let ref = ($("tpl-ref") && $("tpl-ref").value.trim()) || "";
        if (!ref) {
          ref = getNextSeq();
          if ($("tpl-ref")) $("tpl-ref").value = ref;
        }
        const entry = {
          id: "m_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
          ref,
          dir: ($("cp-dir") && $("cp-dir").value) || "صادر",
          prio: ($("cp-prio") && $("cp-prio").value) || "normal",
          inst: ($("tpl-inst") && $("tpl-inst").value.trim()) || "—",
          subj: ($("tpl-subj") && $("tpl-subj").value.trim()) || "مراسلة رسمية",
          body: ($("tpl-body") && $("tpl-body").value) || "",
          sender: ($("cp-sender") && $("cp-sender").value.trim()) || "",
          attach: ($("cp-attach") && $("cp-attach").value.trim()) || "",
          cc: ($("cp-cc") && $("cp-cc").value.trim()) || "",
          date: new Date().toLocaleDateString("ar-DZ")
        };
        const list = loadArchive();
        list.unshift(entry);
        saveArchive(list);
        renderArchive();
        updateProPreview();
        if ($("tpl-out")) $("tpl-out").textContent = "✅ حُفظت المراسلة رقم (" + ref + ") في السجل المحلي.";
      });
    }
    if ($("cp-word-btn")) $("cp-word-btn").addEventListener("click", exportWordDoc);
    if ($("cp-wa-btn")) {
      $("cp-wa-btn").addEventListener("click", async () => {
        const txt = [
          $("a4-ref-txt") ? $("a4-ref-txt").textContent : "",
          $("a4-date-txt") ? $("a4-date-txt").textContent : "",
          $("a4-to-txt") ? $("a4-to-txt").textContent : "",
          $("a4-subj-txt") ? $("a4-subj-txt").textContent : "",
          "",
          $("tpl-body") ? $("tpl-body").value : ""
        ].join("\n");
        try {
          if (navigator.share) { await navigator.share({ title: "مراسلة رسمية", text: txt }); return; }
        } catch {}
        try {
          await navigator.clipboard.writeText(txt);
          if ($("tpl-out")) $("tpl-out").textContent = "✅ نُسخت المراسلة المنسّقة كاملةً إلى الحافظة.";
        } catch {
          if ($("tpl-out")) $("tpl-out").textContent = "تعذّر النسخ التلقائي — استعمل زر نسخ النص.";
        }
      });
    }
    if ($("cp-arch-search")) $("cp-arch-search").addEventListener("input", renderArchive);
    if ($("cp-arch-filter")) $("cp-arch-filter").addEventListener("change", renderArchive);
    if ($("cp-arch-csv")) $("cp-arch-csv").addEventListener("click", exportArchiveCsv);
  }

  function init() {
    if (!$("view-laws") || !$("tpl-kind")) return;
    enhanceSelectOptions();
    injectProControls();
    wireEvents();
    if ($("tpl-subj") && !$("tpl-subj").value.trim()) {
      $("tpl-subj").value = TEMPLATES.inquiry.subj;
      if ($("tpl-body")) $("tpl-body").value = TEMPLATES.inquiry.body;
    }
    updateProPreview();
    renderArchive();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
