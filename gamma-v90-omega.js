/* Gamma V90 OMEGA — Sovereign Legal RAG + Human Bridge + Omni-Simulator (Hardened) */
(() => {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const normAr = s => String(s ?? "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .toLowerCase().trim();
  const KEY_MEM = "voctech_v90_omega_memory";

  // قاعدة قانونية أولية (قابلة للتوسيع والتدقيق من PDF/JSON)
  const LAWS = [
    {
      id: "LAW-TRAIN-01",
      ref: "المرسوم التنفيذي المتعلق بتنظيم التكوين المهني",
      jo: "الجريدة الرسمية (مرجع أولي)",
      article: "المادة 12",
      topic: "الحجم الساعي الأسبوعي",
      text: "يحدد الحجم الساعي الأسبوعي للأستاذ في 18 ساعة بيداغوجية كقاعدة عامة، مع إمكانية اللجوء إلى الساعات الإضافية ضمن السقف المنظم."
    },
    {
      id: "DEC-STAFF-02",
      ref: "المنشور الوزاري حول الرتب والتأهيل",
      jo: "منشور وزاري (مرجع أولي)",
      article: "المادة 5",
      topic: "الرتب والتخصصات",
      text: "يشترط أن يطابق تخصص الأستاذ ورتبته التخصصات المفتوحة في المؤسسة، ويمنع التكليف خارج التخصص إلا بموافقة استثنائية."
    },
    {
      id: "LAW-FIN-03",
      ref: "قانون المالية / المرسوم حول المنح والميزانية",
      jo: "الجريدة الرسمية (مرجع أولي)",
      article: "المادة 33",
      topic: "المنح والميزانية",
      text: "تخضع المنح والتسيير المالي لقواعد الصرف العمومي، ويمنع تجاوز الاعتمادات دون مبرر قانوني."
    }
  ];

  function getMemory() {
    try { return JSON.parse(localStorage.getItem(KEY_MEM) || "[]"); } catch (_) { return []; }
  }
  function pushMemory(entry) {
    try {
      const m = getMemory();
      m.unshift({ t: new Date().toISOString(), ...entry });
      localStorage.setItem(KEY_MEM, JSON.stringify(m.slice(0, 30)));
    } catch (_) {}
  }

  function getCleanInstitutions() {
    const list = (typeof state !== "undefined" && state && Array.isArray(state.institutions)) ? state.institutions : [];
    return list.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
  }

  // بحث قانوني مع تطبيع الحروف العربية
  function searchLaw(query) {
    const q = normAr(query);
    if (!q) return LAWS;
    return LAWS.filter(l =>
      normAr(l.topic + " " + l.text + " " + l.ref + " " + l.article).includes(q)
    );
  }

  // تدقيق قانوني على الأساتذة
  function auditLegalCompliance() {
    const staff = (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
    const issues = [];
    staff.forEach(s => {
      const req = Number(s.requiredHours) || 0;
      if (req > 18) {
        issues.push({
          name: s.name || "أستاذ",
          msg: `المطلوب (${req} س) يتجاوز القاعدة العامة (18 س) — يحتاج مبرراً بالساعات الإضافية.`,
          law: LAWS[0]
        });
      }
    });
    return issues;
  }

  // مراسلة مدعّمة قانونياً
  window.v90LegalLetter = () => {
    const issues = auditLegalCompliance();
    const first = issues[0];
    const citation = first
      ? `استناداً إلى ${first.law.ref} (${first.law.jo}) — ${first.law.article}: ${first.law.text}`
      : `استناداً إلى ${LAWS[0].ref} — ${LAWS[0].article}`;
    pushMemory({ action: "legal_letter", citation });
    if (typeof window.openV80CreativeSuiteModal === "function") {
      window.openV80CreativeSuiteModal();
      setTimeout(() => {
        const notes = document.getElementById("v80-notes");
        if (notes) {
          notes.value = citation;
          if (typeof v80RefreshLetter === "function") v80RefreshLetter();
        }
      }, 220);
    }
  };

  // الموجز السيادي V90 (صوت + نص)
  window.v90SovereignPulse = () => {
    const issues = auditLegalCompliance();
    const mem = getMemory().length;
    const insts = getCleanInstitutions();
    const txt =
      `الموجز السيادي V90 — ولاية تيارت (1400)\n` +
      `• المؤسسات النشطة: ${insts.length}\n` +
      `• مخالفات قانونية محتملة: ${issues.length}\n` +
      `• ذاكرة الأوامر السيادية: ${mem} مدخلاً\n` +
      `• القاعدة القانونية: ${LAWS.length} مراجع أولية محمّلة\n` +
      `التوصية: مراجعة المخالفات ثم توليد مراسلة مدعّمة قانونياً.`;
    if (typeof voiceEmpSay === "function") {
      voiceEmpSay(`الموجز السيادي: لديك يا خالد ${issues.length} تنبيه قانوني و${insts.length} مؤسسة نشطة.`, false);
    }
    if (typeof window.openV80CreativeSuiteModal === "function") window.openV80CreativeSuiteModal();
    setTimeout(() => {
      const el = document.getElementById("v80-pulse-text");
      if (el) el.value = txt;
    }, 250);
  };

  // واجهة V90 الموحدة
  window.openV90OmegaSuite = () => {
    let m = document.getElementById("v90-omega-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v90-omega-modal";
      m.className = "fixed inset-0 z-[10200] bg-[#04070d]/95 backdrop-blur-xl flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    const issues = auditLegalCompliance();
    m.innerHTML = `
      <div class="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#060911] border border-[#e5b869]/50 text-right p-4 space-y-3" dir="rtl">
        <div class="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div class="text-base font-extrabold text-[#f5d694]">👑 V90 OMEGA — الضمير القانوني والوكيل السيادي</div>
            <div class="text-[10.5px] text-slate-300">ربط القوانين والمناشير • تدقيق آلي • وكيل بشري رابط • محاكاة سيادية</div>
          </div>
          <button type="button" onclick="document.getElementById('v90-omega-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button type="button" onclick="v90LegalLetter()" class="p-3 rounded-2xl bg-[#0c1322] border border-[#e5b869]/40 text-xs font-bold text-[#f5d694]">✉️ مراسلة مدعّمة بالقانون</button>
          <button type="button" onclick="v90SovereignPulse()" class="p-3 rounded-2xl bg-[#0c1322] border border-emerald-400/40 text-xs font-bold text-emerald-200">⚡ الموجز السيادي</button>
          <button type="button" onclick="v90BridgePortalLinks()" class="p-3 rounded-2xl bg-[#0c1322] border border-sky-400/40 text-xs font-bold text-sky-200">🔗 جسر روابط المؤسسات</button>
        </div>

        <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3 space-y-2">
          <div class="text-xs font-bold text-[#f5d694]">⚖️ الضمير القانوني — تدقيق فوري</div>
          ${issues.length ? issues.map(i => `
            <div class="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-[11px] text-rose-100">
              <b>${esc(i.name)}:</b> ${esc(i.msg)}<br>
              <span class="text-rose-200">${esc(i.law.ref)} — ${esc(i.law.article)}</span>
            </div>`).join("") : `<div class="text-[11px] text-emerald-200">لا توجد مخالفات ساعات ظاهرة حالياً.</div>`}
        </div>

        <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3 space-y-2">
          <div class="text-xs font-bold text-sky-200">🔎 استعلام قانوني مباشر</div>
          <div class="flex gap-2">
            <input id="v90-law-q" onkeydown="if(event.key==='Enter')v90SearchLawUI()" placeholder="اكتب: الحجم الساعي / الرتب / المنح..." class="flex-1 px-3 py-2 rounded-xl bg-[#060911] border border-white/15 text-xs text-white"/>
            <button type="button" onclick="v90SearchLawUI()" class="px-3 py-2 rounded-xl bg-[#e5b869] text-[#060911] font-extrabold text-xs">بحث</button>
          </div>
          <div id="v90-law-out" class="text-[11px] text-slate-200"></div>
          <div class="text-[10px] text-slate-400">ملاحظة: هذه المراجع أولية قابلة للتوسيع والتدقيق برقم المرسوم الرسمي من الجريدة الرسمية.</div>
        </div>
      </div>
    `;
    m.classList.remove("hidden");
  };

  window.v90SearchLawUI = () => {
    const q = document.getElementById("v90-law-q")?.value || "";
    const res = searchLaw(q);
    const out = document.getElementById("v90-law-out");
    if (!out) return;
    pushMemory({ action: "law_search", q });
    out.innerHTML = res.length ? res.map(r => `
      <div class="p-2 rounded-xl bg-[#060911] border border-white/10 mb-1.5">
        <b class="text-[#f5d694]">${esc(r.article)}</b> — ${esc(r.ref)} (${esc(r.jo)})<br>
        <span>${esc(r.text)}</span>
      </div>`).join("") : `<div class="text-rose-200">لا يوجد نص مطابق في القاعدة الحالية — لا أتخمّن.</div>`;
  };

  // جسر الروابط البشرية (مع استبعاد POF7A + حماية rel="noopener noreferrer" + رابط لإدارة الروابط المؤقتة V88)
  window.v90BridgePortalLinks = () => {
    const insts = getCleanInstitutions();
    const base = location.href.split("?")[0].split("#")[0];
    let m = document.getElementById("v90-portal-links-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v90-portal-links-modal";
      m.className = "fixed inset-0 z-[10210] bg-[#04070d]/95 backdrop-blur-xl flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    m.innerHTML = `
      <div class="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#060911] border border-sky-400/45 p-4 text-right space-y-2" dir="rtl">
        <div class="flex justify-between items-center gap-2 flex-wrap">
          <b class="text-sky-200 text-sm">🔗 روابط بوابة المؤسسات (${insts.length} مؤسسة معتمدة)</b>
          <div class="flex gap-1.5 items-center">
            ${typeof window.openV88TempLinksModal === "function" ? `<button type="button" onclick="openV88TempLinksModal()" class="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-[#e5b869]/50 text-[#f5d694] text-[10.5px] font-bold">⏱️ روابط مؤقتة (2–3 س)</button>` : ""}
            <button type="button" onclick="document.getElementById('v90-portal-links-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 text-white">✕</button>
          </div>
        </div>
        ${insts.slice(0, 40).map(i => {
          const token = i.portalToken || i.token || i.id;
          const url = `${base}?portal=${encodeURIComponent(token)}`;
          return `<div class="p-2.5 rounded-xl bg-[#0c1322] border border-white/10 text-[11px] flex flex-wrap items-center justify-between gap-2">
            <div><b class="text-white">${esc(i.name || i.code || "مؤسسة")}</b><div class="text-slate-300 font-mono break-all" dir="ltr">${esc(url)}</div></div>
            <div class="flex gap-1.5">
              <button type="button" onclick="navigator.clipboard && navigator.clipboard.writeText('${esc(url)}');this.textContent='✅'" class="px-2.5 py-1 rounded-lg bg-[#e5b869] text-[#060911] font-bold">نسخ</button>
              <a href="https://wa.me/?text=${encodeURIComponent(url)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">واتساب</a>
            </div>
          </div>`;
        }).join("")}
      </div>
    `;
    m.classList.remove("hidden");
  };

  // ربط الصوت والقائمة والأزرار
  const hook = () => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v90BrainHooked) {
      window.__v90BrainHooked = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v90) {
          strip.dataset.v90 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('reports','openV90OmegaSuite')" class="px-3 py-1.5 rounded-xl bg-gradient-to-l from-[#e5b869]/35 to-amber-700/25 border border-[#e5b869] text-[10.5px] text-[#f5d694] font-extrabold">👑 V90 أوميغا</button>`);
        }
      };
    }
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v90VoiceHooked) {
      window.__v90VoiceHooked = true;
      const origCmd = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (rawCmd) {
        const cmd = String(rawCmd || "").trim();
        if (/قانون|مادة|منشور|جريدة|مخالفة|امتثال/.test(cmd)) {
          window.openV90OmegaSuite();
          if (typeof voiceEmpSay === "function") voiceEmpSay("فتحتُ الضمير القانوني V90 يا خالد.", false);
          return;
        }
        if (/بوابة|رابط مؤسسة|واتساب|qr/.test(cmd)) {
          window.v90BridgePortalLinks();
          if (typeof voiceEmpSay === "function") voiceEmpSay("هذه روابط المؤسسات جاهزة للمشاركة يا خالد.", false);
          return;
        }
        if (/موجز سيادي|أوميغا|omega/.test(cmd)) {
          window.v90SovereignPulse();
          return;
        }
        return origCmd(cmd);
      };
    }
  };
  setTimeout(hook, 900);
})();
