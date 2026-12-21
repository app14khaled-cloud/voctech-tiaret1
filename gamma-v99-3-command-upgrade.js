/* Gamma V99.3 — Executive Command Upgrade (تحليل عجز التخصصات + بحث شامل Ctrl+K + تصدير CSV لتيارت 14) */
(() => {
  "use strict";

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const normAr = s => String(s ?? "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase().trim();
  const num = (...v) => { for (const x of v) { const n = Number(x); if (!isNaN(n)) return n; } return 0; };

  let LAWS = [];
  try {
    fetch("./laws_sources.json").then(r => r.ok ? r.json() : []).then(a => { if (Array.isArray(a)) LAWS = a; }).catch(() => {});
  } catch (_) {}

  function getInsts() {
    const raw = (typeof state !== "undefined" && state && Array.isArray(state.institutions)) ? state.institutions : [];
    return raw.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
  }
  function getStaff() {
    return (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
  }

  window.v993ExportHoursCSV = () => {
    const staff = getStaff();
    const insts = getInsts();
    if (!staff.length) {
      alert("لا يوجد أساتذة مسجّلون حالياً لتصدير التقرير.");
      return;
    }
    const instName = id => {
      const m = insts.find(i => String(i.id || i.code || "") === String(id || ""));
      return m ? (m.name || m.code || id) : (id || "—");
    };
    const ec = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["الاسم", "المؤسسة", "الرتبة", "التخصص", "الساعات المطلوبة", "الساعات المنجزة", "الفارق"].map(ec).join(",")];
    staff.forEach(s => {
      const req = num(s.requiredHours, s.required_h, s.req, 18);
      const done = num(s.completedHours, s.completed_h, s.done, 0);
      const iid = s.instId ?? s.institutionId ?? s.institution ?? s.inst ?? "";
      rows.push([s.name || "", instName(iid), s.rank || s.grade || "", s.spec || s.specialty || "", req, done, done - req].map(ec).join(","));
    });
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "tiaret_hours_v99_3.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  window.openV993SpecialtyGaps = () => {
    let m = document.getElementById("v993-gap-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v993-gap-modal";
      m.className = "fixed inset-0 z-[10400] bg-[#04070d]/95 backdrop-blur-xl flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    const staff = getStaff();
    const map = new Map();
    staff.forEach(s => {
      const sp = String(s.spec || s.specialty || "غير محدد").trim() || "غير محدد";
      const req = num(s.requiredHours, s.required_h, s.req, 18);
      const done = num(s.completedHours, s.completed_h, s.done, 0);
      const cur = map.get(sp) || { n: 0, req: 0, done: 0 };
      cur.n++; cur.req += req; cur.done += done;
      map.set(sp, cur);
    });
    const rows = [...map.entries()].sort((a, b) => (a[1].done - a[1].req) - (b[1].done - b[1].req));
    m.innerHTML = `
      <div class="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-3xl bg-[#060911] border border-[#e5b869]/55 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <div class="text-sm font-extrabold text-[#f5d694]">🎯 تحليل العجز والفائض حسب التخصص (V99.3)</div>
            <div class="text-[10.5px] text-slate-300">${staff.length} أستاذ مسجّل • ${rows.length} تخصص</div>
          </div>
          <div class="flex gap-2">
            <button type="button" onclick="v993ExportHoursCSV()" class="px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/45 text-sky-200 text-[10.5px] font-bold">📥 تصدير CSV</button>
            <button type="button" onclick="document.getElementById('v993-gap-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 text-white font-bold">✕</button>
          </div>
        </div>
        <div class="p-4">
          ${rows.length ? `
          <div class="overflow-x-auto">
            <table class="w-full text-xs text-right border-collapse">
              <thead><tr class="text-[#f5d694] border-b border-white/10"><th class="p-2">التخصص</th><th class="p-2">الأساتذة</th><th class="p-2">مطلوب</th><th class="p-2">منجز</th><th class="p-2">الفارق</th><th class="p-2">الإنجاز</th></tr></thead>
              <tbody>
                ${rows.map(([sp, v]) => {
                  const diff = v.done - v.req;
                  const pct = v.req > 0 ? Math.round((v.done / v.req) * 100) : 0;
                  const col = diff >= 0 ? "text-emerald-300" : "text-rose-300";
                  return `<tr class="border-b border-white/5"><td class="p-2 font-bold text-slate-100">${esc(sp)}</td><td class="p-2">${v.n}</td><td class="p-2">${v.req}</td><td class="p-2">${v.done}</td><td class="p-2 font-bold ${col}">${diff >= 0 ? "+" : ""}${diff}</td><td class="p-2">${pct}%</td></tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>` : `<div class="text-center text-slate-400 text-xs py-10">لا يوجد أساتذة مسجّلون بعد. استورد قائمة Excel أو اسحب بيانات البوابة (V87) ليُحسب العجز تلقائياً.</div>`}
        </div>
      </div>
    `;
    m.classList.remove("hidden");
  };

  window.v993OpenCommandPalette = () => {
    let m = document.getElementById("v993-cmd-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v993-cmd-modal";
      m.className = "fixed inset-0 z-[10410] bg-[#04070d]/92 backdrop-blur-xl flex items-start justify-center pt-16 p-3";
      m.onclick = e => { if (e.target.id === "v993-cmd-modal") m.classList.add("hidden"); };
      document.body.appendChild(m);
    }
    m.innerHTML = `
      <div class="w-full max-w-2xl rounded-3xl bg-[#0a101d] border border-[#e5b869]/55 shadow-2xl overflow-hidden text-right" dir="rtl">
        <div class="flex items-center gap-2 px-4 py-3 border-b border-white/10">
          <span>⌘</span>
          <input id="v993-cmd-q" placeholder="ابحث في 35 مؤسسة، الأساتذة، الجرائد الرسمية، أو التطبيقات…" class="flex-1 bg-transparent border-0 outline-none text-sm text-white placeholder-slate-400">
          <button type="button" onclick="document.getElementById('v993-cmd-modal').classList.add('hidden')" class="text-xs px-2 py-1 rounded-lg bg-white/10 text-slate-200">إغلاق</button>
        </div>
        <div id="v993-cmd-res" class="max-h-80 overflow-y-auto p-3 space-y-1.5"></div>
      </div>
    `;
    m.classList.remove("hidden");
    const inp = m.querySelector("#v993-cmd-q");
    const res = m.querySelector("#v993-cmd-res");
    const draw = () => {
      const q = normAr(inp.value);
      const hits = [];
      // Quick actions
      [
        { ico: "🏛️", t: "المرصد PRO (V99.3)", d: "كوكبة الكريستالات + الأمثلية + تنبؤ 180 يوم", fn: "v98OpenObservatory" },
        { ico: "🎯", t: "تحليل العجز حسب التخصص (V99.3)", d: "حساب الفارق ونسبة الإنجاز لكل تخصص", fn: "openV993SpecialtyGaps" },
        { ico: "📥", t: "تصدير تقرير الساعات CSV (V99.3)", d: "ملف UTF-8 متوافق مع Excel", fn: "v993ExportHoursCSV" },
        { ico: "🧩", t: "كل تطبيقات غاما (30 تطبيقاً)", d: "مركز نواة غاما الموحّد", fn: "openV96AllAppsHub" },
        { ico: "🎓", t: "RNFC وتكوين (V84)", d: "القطاعات والأنماط والرموز الرسمية", fn: "openV84RnfcModal" },
        { ico: "☁️", t: "البحث السحابي الموحّد (V85)", d: "قاعدة Firestore المعرفية", fn: "openV85CloudSearchModal" }
      ].filter(a => !q || normAr(`${a.t} ${a.d}`).includes(q)).forEach(a => hits.push({
        html: `<button type="button" onclick="document.getElementById('v993-cmd-modal').classList.add('hidden');if(typeof ${a.fn}==='function')${a.fn}();" class="w-full text-right rounded-xl bg-white/5 hover:bg-[#e5b869]/18 border border-white/10 px-3 py-2 flex items-center justify-between gap-2"><span class="text-xs font-bold text-slate-100">${a.ico} ${esc(a.t)}</span><span class="text-[10px] text-slate-400">${esc(a.d)}</span></button>`
      }));

      // Laws
      LAWS.filter(l => !q || normAr(`${l.ref} ${l.title}`).includes(q)).slice(0, 4).forEach(l => hits.push({
        html: `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" class="block w-full text-right rounded-xl bg-emerald-500/10 border border-emerald-400/25 px-3 py-2 text-xs text-emerald-200 hover:bg-emerald-500/20">📜 ${esc(l.ref)} — ${esc(l.title)}</a>`
      }));

      // Institutions (max 5)
      getInsts().filter(i => !q || normAr(`${i.name} ${i.code} ${i.commune || ""}`).includes(q)).slice(0, 5).forEach(i => hits.push({
        html: `<div class="rounded-xl bg-sky-500/10 border border-sky-400/25 px-3 py-2 text-xs text-sky-100">🏢 ${esc(i.name || i.code)} <span class="text-[10px] text-slate-400">(${esc(i.code || "")})</span></div>`
      }));

      // Staff (max 5)
      if (q) {
        getStaff().filter(s => normAr(`${s.name} ${s.spec || s.specialty || ""}`).includes(q)).slice(0, 5).forEach(s => hits.push({
          html: `<div class="rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-xs text-amber-100">👨‍🏫 ${esc(s.name || "")} <span class="text-[10px] text-slate-300">(${esc(s.spec || s.specialty || "")})</span></div>`
        }));
      }

      res.innerHTML = hits.map(h => h.html).join("") || `<div class="text-center text-xs text-slate-400 py-6">لا توجد نتائج مطابقة.</div>`;
    };
    inp.oninput = draw;
    draw();
    setTimeout(() => inp.focus(), 60);
  };

  // Global keyboard shortcut Ctrl+K / Cmd+K (admin mode only)
  document.addEventListener("keydown", e => {
    if (/[?&]portal=/.test(window.location.search || "")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      window.v993OpenCommandPalette();
    }
  });
})();
