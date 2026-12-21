/* Gamma V80 Creative Executive Suite — Official Letters + What-If Simulator + Morning Pulse */
(() => {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function getInsts() {
    try {
      if (typeof state !== "undefined" && state && Array.isArray(state.institutions)) {
        return state.institutions.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
      }
      if (typeof INSTITUTIONS !== "undefined" && Array.isArray(INSTITUTIONS)) {
        return INSTITUTIONS.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
      }
    } catch (_) {}
    return [{ id: "1400", name: "مديرية التكوين والتعليم المهنيين لولاية تيارت (1400)", capacity: 0 }];
  }

  function buildLetterHtml() {
    const type = document.getElementById("v80-tpl")?.value || "inquiry";
    const inst = document.getElementById("v80-inst")?.value || "المؤسسة المعنية";
    const refNo = (document.getElementById("v80-ref")?.value || "___/م.ت.ت.م/2026").trim();
    const subjectCustom = (document.getElementById("v80-subj")?.value || "").trim();
    const notes = (document.getElementById("v80-notes")?.value || "").trim();
    const today = new Date().toLocaleDateString("ar-DZ", { year: "numeric", month: "long", day: "numeric" });

    const templates = {
      inquiry: {
        subject: subjectCustom || "طلب توضيح وتحديث كشف الحجم الساعي",
        body: `يشرفني أن أطلب منكم موافاتنا في أجل أقصاه ثمانية وأربعون (48) ساعة بتقرير مفصل يوضح أسباب التأخر في إرسال كشف الحجم الساعي المحدّث لمؤسستكم، مع تبيان التخصصات التي تسجّل عجزاً أو فائضاً بيداغوجياً إن وُجدت.`
      },
      deficit: {
        subject: subjectCustom || "إشعار بعجز بيداغوجي وطلب خطة تغطية",
        body: `تبعاً لمعالجة معطيات المنظومة الولائية، لوحظ وجود عجز في التغطية الساعية على مستوى مؤسستكم. وعليه، يُرجى اقتراح خطة تغطية عملية (إعادة توزيع، ساعات إضافية، أو تنسيق مع المؤسسات المجاورة) وإرسالها قبل نهاية الأسبوع الجاري.`
      },
      general: {
        subject: subjectCustom || "مراسلة إدارية رسمية",
        body: `يشرفني أن أنهي إلى علمكم أنه تقرر اتخاذ التدابير الإدارية والبيداغوجية اللازمة لضمان حسن سير التكوين في مؤسستكم، والالتزام بالمواعيد المحددة لرفع المعطيات الدورية عبر القنوات الرسمية.`
      },
      minutes: {
        subject: subjectCustom || "محضر اجتماع وتكليف بمهمة",
        body: `على إثر الاجتماع التنسيقي المنعقد بمقر المديرية الولائية للتكوين والتعليم المهنيين لولاية تيارت، جرى تقييم وضعية الإرسال والتغطية البيداغوجية واعتماد توصيات عملية للمتابعة الميدانية خلال الفترة القادمة.`
      }
    };
    const t = templates[type] || templates.general;

    return `
      <div id="v80-letter-sheet" style="background:#fff;color:#111827;padding:28px;border-radius:14px;font-family:'Segoe UI',Tahoma,sans-serif;line-height:1.95;direction:rtl;text-align:right;border:1px solid #cbd5e1">
        <div style="text-align:center;font-weight:800;font-size:14px;line-height:1.7;border-bottom:2px solid #111827;padding-bottom:10px;margin-bottom:14px">
          الجمهورية الجزائرية الديمقراطية الشعبية<br>
          وزارة التكوين والتعليم المهنيين<br>
          مديرية التكوين والتعليم المهنيين لولاية تيارت (1400)
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:14px">
          <div><b>الرقم:</b> ${esc(refNo)}</div>
          <div><b>تيارت في:</b> ${esc(today)}</div>
        </div>
        <div style="text-align:center;font-weight:800;font-size:13.5px;margin-bottom:14px">
          إلى السيد(ة) مدير(ة): ${esc(inst)}
        </div>
        <div style="font-size:13px;margin-bottom:10px"><b>الموضوع:</b> ${esc(t.subject)}.</div>
        <p style="font-size:13px;margin:0 0 12px;text-align:justify">${esc(t.body)}</p>
        ${notes ? `<p style="font-size:13px;margin:0 0 12px;text-align:justify"><b>ملاحظات إضافية:</b> ${esc(notes)}</p>` : ""}
        <p style="font-size:13px;margin:0 0 24px">وتفضلوا بقبول فائق عبارات التقدير والاحترام.</p>
        <div style="text-align:left;font-weight:800;font-size:13px;margin-top:26px">
          مدير التكوين والتعليم المهنيين<br><span style="font-weight:400;font-size:11px;color:#475569">الإمضاء والختم</span>
        </div>
      </div>
    `;
  }

  window.v80RefreshLetter = () => {
    const prev = document.getElementById("v80-letter-preview");
    if (prev) prev.innerHTML = buildLetterHtml();
  };

  window.v80ExportWord = () => {
    const content = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>مراسلة رسمية</title></head><body>${buildLetterHtml()}</body></html>`;
    const blob = new Blob([content], { type: "application/msword;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gamma_letter_tiaret_${new Date().toISOString().slice(0,10)}.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };

  window.v80PrintLetter = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>طباعة مراسلة رسمية</title><style>@page{size:A4;margin:18mm}body{margin:0}</style></head><body>${buildLetterHtml()}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  };

  // Interactive What-If Simulator
  window.v80UpdateWhatIf = () => {
    const tr = Number(document.getElementById("v80-sl-trainees")?.value || 0);
    const hr = Number(document.getElementById("v80-sl-hours")?.value || 0);
    const st = Number(document.getElementById("v80-sl-staff")?.value || 0);

    document.getElementById("v80-lb-trainees").textContent = (tr >= 0 ? "+" : "") + tr + "%";
    document.getElementById("v80-lb-hours").textContent = "+" + hr + " س";
    document.getElementById("v80-lb-staff").textContent = "+" + st + "%";

    const staffList = (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
    const baseReq = staffList.reduce((a, x) => a + (Number(x.requiredHours) || 0), 0) || 1200;
    const baseDone = staffList.reduce((a, x) => a + (Number(x.completedHours) || 0), 0) || 960;
    const baseCount = staffList.length || 60;

    const projReq = Math.round(baseReq * (1 + tr / 100));
    const projCap = Math.round((baseDone + baseCount * hr) * (1 + st / 100));
    const gap = Math.max(0, projReq - projCap);
    const cov = projReq ? Math.min(100, Math.round((projCap / projReq) * 100)) : 100;
    const color = cov >= 95 ? "#34d399" : cov >= 80 ? "#e5b869" : "#fb7185";
    const verdict = cov >= 95 ? "توازن ممتاز مع هامش أمان مريح." : cov >= 80 ? "توازن متوسط — يُنصح بتعزيز الساعات الإضافية في التخصصات الحرجة." : "خطر عجز ملموس — يلزم فتح مناصب أو إعادة توزيع بين المؤسسات.";

    const out = document.getElementById("v80-whatif-out");
    if (out) {
      out.innerHTML = `
        <div class="grid grid-cols-3 gap-2 text-center text-[11px] mt-2">
          <div class="rounded-xl bg-[#070b14] border border-white/10 p-2"><div class="text-slate-400">الحجم المطلوب المتوقع</div><div class="font-black text-white text-sm">${projReq} س</div></div>
          <div class="rounded-xl bg-[#070b14] border border-white/10 p-2"><div class="text-slate-400">القدرة المتاحة</div><div class="font-black text-sky-300 text-sm">${projCap} س</div></div>
          <div class="rounded-xl bg-[#070b14] border border-white/10 p-2"><div class="text-slate-400">نسبة التغطية</div><div class="font-black text-sm" style="color:${color}">${cov}%</div></div>
        </div>
        <div class="w-full h-2.5 rounded-full bg-[#070b14] overflow-hidden mt-2.5 border border-white/10">
          <div style="width:${cov}%;background:${color};height:100%;transition:all .2s ease"></div>
        </div>
        <div class="text-[11px] text-slate-300 mt-2">العجز المتبقي: <b style="color:${color}">${gap} ساعة</b> — ${verdict}</div>
      `;
    }
  };

  // Executive Morning Pulse generator
  window.v80GeneratePulse = () => {
    const insts = getInsts();
    let chainLen = 0, canLen = 0, tasksOpen = 0, secScore = 0;
    try { chainLen = JSON.parse(localStorage.getItem("voctech_v65_hash_chain") || "[]").length; } catch (_) {}
    try { canLen = JSON.parse(localStorage.getItem("voctech_v66_canary_log") || "[]").length; } catch (_) {}
    try { tasksOpen = JSON.parse(localStorage.getItem("voctech_v77_kanban_tasks") || "[]").filter(t => t.status !== "done").length; } catch (_) {}
    try { if (typeof _v74EvaluateWalls === "function") secScore = _v74EvaluateWalls().score; } catch (_) {}
    let riskNote = "لا تنبيهات مخاطر مرتفعة.";
    try {
      if (window.__v79 && typeof window.__v79.analyzeSector === "function") {
        const res = window.__v79.analyzeSector();
        const top = res.rows.filter(r => r.n > 0).sort((a, b) => b.sc - a.sc)[0];
        if (top) riskNote = `أعلى مؤشر خطر حالياً: ${top.i.name} (${top.sc}/100).`;
        else riskNote = `${res.rows.filter(r => !r.n).length} مؤسسة بلا أساتذة مسجّلين في الجلسة الحالية.`;
      }
    } catch (_) {}

    const text = `الموجز التنفيذي الصباحي — غاما (تيارت 1400)\n` +
      `التاريخ: ${new Date().toLocaleDateString("ar-DZ")}\n` +
      `1) المؤسسات المعتمدة النشطة: ${insts.length} مؤسسة (مع استبعاد POF7A).\n` +
      `2) مؤشر المخاطر: ${riskNote}\n` +
      `3) المهام المفتوحة في لوحة Kanban: ${tasksOpen} مهمة.\n` +
      `4) جاهزية درع خلية النحل الأمني: ${secScore}% | كتل SHA-256: ${chainLen} | تنبيهات الكناري: ${canLen}.\n` +
      `التوصية: مراجعة المؤسسات المتأخرة أولاً ثم تثبيت نسخة احتياطية مشفّرة (.vault).`;

    const el = document.getElementById("v80-pulse-text");
    if (el) el.value = text;
    if (typeof voiceEmpSay === "function") {
      voiceEmpSay(`صباح الخير يا خالد. لديك ${insts.length} مؤسسة نشطة، وجاهزية درع خلية النحل هي ${secScore} بالمئة، و${tasksOpen} مهمة مفتوحة.`, false);
    }
  };

  window.openV80CreativeSuiteModal = () => {
    let m = document.getElementById("v80-creative-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v80-creative-modal";
      m.className = "fixed inset-0 z-[10105] bg-[#04070d]/92 backdrop-blur-lg flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    const insts = getInsts();
    m.innerHTML = `
      <div class="w-full max-w-4xl max-h-[93vh] overflow-y-auto rounded-3xl bg-[#070b14] border border-[#e5b869]/45 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <div class="text-base font-extrabold text-[#e5b869]">✨ استوديو غاما التنفيذي (V80)</div>
            <div class="text-[10.5px] text-slate-400">مراسلات رسمية جاهزة للطباعة وWord + محاكي «ماذا لو؟» التفاعلي + الموجز الصباحي</div>
          </div>
          <button type="button" onclick="document.getElementById('v80-creative-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>
        <div class="p-4 space-y-4 text-xs text-slate-200">
          <!-- 1. Morning Executive Pulse -->
          <div class="rounded-2xl bg-[#0e1627] border border-emerald-400/25 p-3.5 space-y-2">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <span class="font-extrabold text-emerald-300">⚡ الموجز التنفيذي الصباحي (يجمع كل طبقات غاما)</span>
              <div class="flex gap-1.5">
                <button type="button" onclick="v80GeneratePulse()" class="px-3 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/40 text-emerald-100 font-bold">توليد وقراءة</button>
                <button type="button" onclick="navigator.clipboard && navigator.clipboard.writeText(document.getElementById('v80-pulse-text').value); this.textContent='✅ نُسخ'" class="px-3 py-1 rounded-lg bg-white/10 text-white font-bold">نسخ</button>
              </div>
            </div>
            <textarea id="v80-pulse-text" rows="5" readonly class="w-full rounded-xl bg-[#070b14] border border-white/10 p-2.5 text-[11px] text-slate-100 leading-6"></textarea>
          </div>

          <!-- 2. Interactive What-If Simulator -->
          <div class="rounded-2xl bg-[#0e1627] border border-sky-400/25 p-3.5 space-y-2.5">
            <div class="font-extrabold text-sky-300">🔮 محاكي «ماذا لو؟» التفاعلي للتوازن الساعي</div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
              <label class="block">تغير المتربصين: <b id="v80-lb-trainees" class="text-[#e5b869]">0%</b>
                <input id="v80-sl-trainees" type="range" min="-20" max="50" value="0" oninput="v80UpdateWhatIf()" class="w-full mt-1 accent-[#e5b869]"/>
              </label>
              <label class="block">ساعات إضافية/أستاذ: <b id="v80-lb-hours" class="text-[#e5b869]">+0 س</b>
                <input id="v80-sl-hours" type="range" min="0" max="12" value="0" oninput="v80UpdateWhatIf()" class="w-full mt-1 accent-[#e5b869]"/>
              </label>
              <label class="block">تعزيز التأطير: <b id="v80-lb-staff" class="text-[#e5b869]">+0%</b>
                <input id="v80-sl-staff" type="range" min="0" max="40" value="0" oninput="v80UpdateWhatIf()" class="w-full mt-1 accent-[#e5b869]"/>
              </label>
            </div>
            <div id="v80-whatif-out"></div>
          </div>

          <!-- 3. Official Correspondence Builder -->
          <div class="rounded-2xl bg-[#0e1627] border border-[#e5b869]/30 p-3.5 space-y-2.5">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <span class="font-extrabold text-[#e5b869]">📑 استوديو المراسلات الرسمية (تيارت 1400)</span>
              <div class="flex gap-1.5 flex-wrap">
                <button type="button" onclick="v80PrintLetter()" class="px-3 py-1 rounded-lg bg-[#e5b869] text-[#070b14] font-extrabold">🖨️ طباعة A4</button>
                <button type="button" onclick="v80ExportWord()" class="px-3 py-1 rounded-lg bg-sky-500/25 border border-sky-400/40 text-sky-100 font-bold">📄 تصدير Word (.doc)</button>
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
              <select id="v80-tpl" onchange="v80RefreshLetter()" class="rounded-xl bg-[#070b14] border border-white/15 px-2.5 py-1.5 text-white">
                <option value="inquiry">استفسار إداري</option>
                <option value="deficit">إشعار بعجز بيداغوجي</option>
                <option value="general">مراسلة رسمية عامة</option>
                <option value="minutes">محضر اجتماع وتكليف</option>
              </select>
              <select id="v80-inst" onchange="v80RefreshLetter()" class="rounded-xl bg-[#070b14] border border-white/15 px-2.5 py-1.5 text-white">
                ${insts.map(i => `<option value="${esc(i.name)}">${esc(i.name)}</option>`).join("")}
              </select>
              <input id="v80-ref" oninput="v80RefreshLetter()" placeholder="الرقم المرجعي" value="142/م.ت.ت.م/2026" class="rounded-xl bg-[#070b14] border border-white/15 px-2.5 py-1.5 text-white"/>
              <input id="v80-subj" oninput="v80RefreshLetter()" placeholder="تخصيص الموضوع (اختياري)" class="rounded-xl bg-[#070b14] border border-white/15 px-2.5 py-1.5 text-white"/>
            </div>
            <input id="v80-notes" oninput="v80RefreshLetter()" placeholder="ملاحظات أو توجيهات إضافية تُدرج تلقائياً في نص المراسلة…" class="w-full rounded-xl bg-[#070b14] border border-white/15 px-3 py-1.5 text-[11px] text-white"/>
            <div id="v80-letter-preview" class="max-h-72 overflow-y-auto"></div>
          </div>
        </div>
      </div>
    `;
    m.classList.remove("hidden");
    v80GeneratePulse();
    v80UpdateWhatIf();
    v80RefreshLetter();
  };

  // Hook into V73 Radial Brain & Voice Commands
  const hook = () => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v80BrainHooked) {
      window.__v80BrainHooked = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v80) {
          strip.dataset.v80 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('reports','openV80CreativeSuiteModal')" class="px-3 py-1.5 rounded-xl bg-gradient-to-l from-[#e5b869]/30 to-amber-600/20 border border-[#e5b869]/70 text-[10.5px] text-[#e5b869] font-extrabold">✨ استوديو غاما (V80)</button>`);
        }
      };
    }
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v80VoiceHooked) {
      window.__v80VoiceHooked = true;
      const origCmd = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (rawCmd) {
        const cmd = String(rawCmd || "").trim();
        if (/مراسلة|مراسلات|نموذج|نماذج|رسالة رسمية|استفسار|محاكاة|ماذا لو|موجز الصباح|استوديو/.test(cmd)) {
          window.openV80CreativeSuiteModal();
          if (typeof voiceEmpSay === "function") voiceEmpSay("فتحتُ لك استوديو غاما التنفيذي للمراسلات الرسمية ومحاكي ماذا لو والموجز الصباحي يا خالد.", false);
          return;
        }
        return origCmd(cmd);
      };
    }
  };
  setTimeout(hook, 600);
})();
