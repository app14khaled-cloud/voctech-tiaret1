/* Gamma V103 — Executive Miracle Orchestrator (ملخّص القيادة التنفيذي الموحّد لولاية تيارت 14)
   Integrates real live outputs from:
   - 35 Tiaret Institutions (POF7A strictly excluded) & state.staff
   - V102 Weekly Autopilot (window.__v102)
   - V101 Data Doctor (window.__v101)
   - V100 Time Machine (window.__v100)
   - V99.3 Specialty Gap Analyzer & Command Palette
   Features: Unified Executive Briefing Modal, Spoken Arabic Readout, Printable Brief Download,
             Voice Triggers ("ملخص الصباح" / "تقرير القيادة" / "المعجزة"), Clean Floating Button (hidden in ?portal=) */
(() => {
  "use strict";

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (...v) => { for (const x of v) { const n = Number(x); if (!isNaN(n)) return n; } return 0; };
  const isPortal = () => /[?&]portal=/.test(window.location.search || "");

  function safeCall(fn, fallback = null) {
    try { return typeof fn === "function" ? fn() : fallback; } catch (_) { return fallback; }
  }

  function gatherLiveBrief() {
    const rawInsts = (typeof state !== "undefined" && state && Array.isArray(state.institutions)) ? state.institutions : [];
    const insts = rawInsts.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
    const staff = (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];

    const req = staff.reduce((a, s) => a + num(s.requiredHours, s.required_h, s.req, 18), 0);
    const done = staff.reduce((a, s) => a + num(s.completedHours, s.completed_h, s.done, 0), 0);
    const pct = req > 0 ? Math.round((done / req) * 100) : 0;

    // Specialty shortages (top 3)
    const spMap = new Map();
    staff.forEach(s => {
      const sp = String(s.spec || s.specialty || "غير محدد").trim() || "غير محدد";
      const cur = spMap.get(sp) || { sp, req: 0, done: 0, n: 0 };
      cur.n++;
      cur.req += num(s.requiredHours, s.required_h, s.req, 18);
      cur.done += num(s.completedHours, s.completed_h, s.done, 0);
      spMap.set(sp, cur);
    });
    const topGaps = [...spMap.values()]
      .map(x => ({ ...x, diff: x.done - x.req }))
      .filter(x => x.diff < 0)
      .sort((a, b) => a.diff - b.diff)
      .slice(0, 3);

    // V101 Data Doctor live score
    let doctorScore = null, doctorIssues = 0;
    if (window.__v101 && typeof window.__v101.scan === "function" && typeof window.__v101.score === "function") {
      try {
        const sc = window.__v101.scan();
        doctorScore = window.__v101.score(sc);
        doctorIssues = Array.isArray(sc) ? sc.length : (sc && typeof sc === "object" ? Object.values(sc).reduce((a, v) => a + (Array.isArray(v) ? v.length : 0), 0) : 0);
      } catch (_) {}
    }

    // V102 Weekly Autopilot live plan
    let autoTop = [], quickWins = 0;
    if (window.__v102 && typeof window.__v102.plan === "function") {
      try {
        const pl = window.__v102.plan();
        if (pl && Array.isArray(pl.items)) {
          autoTop = pl.items.slice(0, 4);
          quickWins = Array.isArray(pl.quickWins) ? pl.quickWins.length : 0;
        } else if (Array.isArray(pl)) {
          autoTop = pl.slice(0, 4);
        }
      } catch (_) {}
    }

    return {
      dateStr: new Date().toLocaleDateString("ar-DZ", { weekday: "long", year: "numeric", month: "long", day: "numeric" }),
      instCount: insts.length,
      staffCount: staff.length,
      req, done, diff: done - req, pct,
      topGaps, doctorScore, doctorIssues, autoTop, quickWins
    };
  }

  function spokenSummary(b) {
    const parts = [
      `الملخص التنفيذي لولاية تيارت، إصدار 103.`,
      `لدينا ${b.instCount} مؤسسة معتمدة، و${b.staffCount} أستاذ مسجّل.`
    ];
    if (b.staffCount > 0) {
      parts.push(`نسبة الإنجاز العام ${b.pct} بالمئة، بإجمالي ${b.done} من ${b.req} ساعة.`);
    } else {
      parts.push(`لا يوجد أساتذة مسجّلون بعد في هذه الجلسة.`);
    }
    if (b.doctorScore !== null) parts.push(`درجة صحة البيانات وفق طبيب البيانات هي ${b.doctorScore} من 100.`);
    if (b.quickWins > 0) parts.push(`وهناك ${b.quickWins} حالة مكسب سريع متبقّ لها 4 ساعات أو أقل.`);
    if (b.topGaps.length) parts.push(`أكبر عجز تخصصي في ${b.topGaps[0].sp} بفارق ${Math.abs(b.topGaps[0].diff)} ساعة.`);
    return parts.join(" ");
  }

  window.v103SpeakBrief = () => {
    const text = spokenSummary(gatherLiveBrief());
    if (typeof window.voiceEmpSay === "function") {
      try { window.voiceEmpSay(text, false); return; } catch (_) {}
    }
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "ar-SA"; u.rate = 0.96;
        window.speechSynthesis.speak(u);
      } catch (_) {}
    }
  };

  window.v103DownloadBriefHtml = () => {
    const b = gatherLiveBrief();
    const doc = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>الملخص التنفيذي V103 — تيارت 14</title>
<style>body{font-family:Tahoma,Arial;padding:28px;color:#0f172a;line-height:1.7}h1{color:#0f172a;border-bottom:2px solid #d4a147;padding-bottom:8px}.kpis{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.kpi{border:1px solid #cbd5e1;border-radius:10px;padding:10px 16px;min-width:120px;text-align:center}.kpi b{font-size:20px;display:block;color:#0f766e}ul{padding-right:20px}</style></head><body>
<h1>الملخص التنفيذي لقطاع التكوين المهني — ولاية تيارت (V103)</h1>
<p>التاريخ: ${esc(b.dateStr)}</p>
<div class="kpis">
  <div class="kpi"><b>${b.instCount}</b>مؤسسة</div>
  <div class="kpi"><b>${b.staffCount}</b>أستاذ</div>
  <div class="kpi"><b>${b.pct}%</b>نسبة الإنجاز</div>
  <div class="kpi"><b>${b.done}/${b.req}</b>الساعات</div>
  ${b.doctorScore !== null ? `<div class="kpi"><b>${b.doctorScore}/100</b>صحة البيانات</div>` : ""}
</div>
<h3>أكبر 3 تخصصات تعاني عجزاً</h3>
${b.topGaps.length ? `<ul>${b.topGaps.map(g => `<li><b>${esc(g.sp)}</b>: فارق ${g.diff} ساعة (${g.done}/${g.req})</li>`).join("")}</ul>` : `<p>لا يوجد عجز تخصصي مسجّل حالياً.</p>`}
<p style="margin-top:24px;font-size:11px;color:#64748b">أُنشئ تلقائياً بواسطة ADMIN INTELLIGENCE OS · V103</p>
</body></html>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([doc], { type: "text/html;charset=utf-8" }));
    a.download = "tiaret_executive_brief_v103.html";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  window.v103GoTab = (tabName) => {
    const m = document.getElementById("v103-modal");
    if (m) m.classList.add("hidden");
    if (typeof window.switchTab === "function") window.switchTab(tabName);
  };

  window.openV103BriefingModal = () => {
    const b = gatherLiveBrief();
    let m = document.getElementById("v103-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v103-modal";
      m.className = "fixed inset-0 z-[10430] bg-[#04070d]/95 backdrop-blur-xl flex items-center justify-center p-3";
      m.onclick = e => { if (e.target.id === "v103-modal") m.classList.add("hidden"); };
      document.body.appendChild(m);
    }

    const pColor = b.pct >= 70 ? "text-emerald-300" : b.pct >= 40 ? "text-amber-300" : "text-rose-300";
    m.innerHTML = `
      <div class="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#060911] border border-[#e5b869]/60 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-gradient-to-l from-[#e5b869]/18 to-transparent gap-3 flex-wrap">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-base font-extrabold text-[#f5d694]">✨ ملخّص القيادة التنفيذي الموحّد</span>
              <span class="px-2 py-0.5 rounded-full bg-[#e5b869] text-[#060911] text-[10px] font-black font-mono">V109</span>
            </div>
            <div class="text-[11px] text-slate-300 mt-0.5">${esc(b.dateStr)} • يجمع بيانات V100 + V101 + V102 + V99.4 في شاشة واحدة</div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="v103SpeakBrief()" class="px-3 py-1.5 rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-200 text-[11px] font-bold">🎙️ استمع</button>
            <button type="button" onclick="v103DownloadBriefHtml()" class="px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[11px] font-bold">⬇ تنزيل التقرير</button>
            <button type="button" onclick="document.getElementById('v103-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
          </div>
        </div>

        <div class="p-4 space-y-4">
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
            <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3"><div class="text-xl font-black text-[#f5d694]">${b.instCount}</div><div class="text-[10px] text-slate-400">مؤسسة حقيقية</div></div>
            <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3"><div class="text-xl font-black text-sky-300">${b.staffCount}</div><div class="text-[10px] text-slate-400">أستاذ مسجّل</div></div>
            <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3"><div class="text-xl font-black ${pColor}">${b.staffCount ? (b.pct + "%") : "—"}</div><div class="text-[10px] text-slate-400">الإنجاز العام</div></div>
            <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3"><div class="text-xl font-black ${b.doctorScore !== null ? (b.doctorScore >= 80 ? "text-emerald-300" : "text-amber-300") : "text-slate-400"}">${b.doctorScore !== null ? (b.doctorScore + "%") : "—"}</div><div class="text-[10px] text-slate-400">طبيب البيانات (V101)</div></div>
            <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3"><div class="text-xl font-black text-purple-300">${b.quickWins}</div><div class="text-[10px] text-slate-400">مكاسب سريعة (V102)</div></div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3.5">
              <div class="text-xs font-extrabold text-[#f5d694] mb-2">🎯 أكبر التخصصات عجزاً (V99.3)</div>
              ${b.topGaps.length ? b.topGaps.map(g => `
                <div class="flex items-center justify-between text-xs py-1.5 border-b border-white/5 last:border-0">
                  <span class="text-slate-100 font-bold">${esc(g.sp)}</span>
                  <span class="text-rose-300 font-mono font-bold">${g.diff} س (${g.done}/${g.req})</span>
                </div>`).join("") : `<div class="text-[11px] text-slate-400 py-3">لا يوجد عجز تخصصي مسجّل حالياً.</div>`}
            </div>

            <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3.5">
              <div class="text-xs font-extrabold text-[#f5d694] mb-2">🧭 محركات الإدارة المدمجة (ضغطة واحدة)</div>
              <div class="grid grid-cols-2 gap-2 text-[11px]">
                <button type="button" onclick="v103GoTab('dashboard')" class="py-2 px-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 font-bold">🛫 الطيار الآلي (V102)</button>
                <button type="button" onclick="v103GoTab('settings')" class="py-2 px-2 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-200 font-bold">🩺 طبيب البيانات (V101)</button>
                <button type="button" onclick="v103GoTab('settings')" class="py-2 px-2 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-200 font-bold">⏳ آلة الزمن (V100)</button>
                <button type="button" onclick="document.getElementById('v103-modal').classList.add('hidden');window.v98OpenObservatory&&v98OpenObservatory()" class="py-2 px-2 rounded-xl bg-[#e5b869]/18 border border-[#e5b869]/45 text-[#f5d694] font-bold">🏛️ المرصد PRO</button>
                <button type="button" onclick="document.getElementById('v103-modal').classList.add('hidden');window.v97OpenGA&&v97OpenGA()" class="py-2 px-2 rounded-xl bg-purple-500/15 border border-purple-400/35 text-purple-200 font-bold">🧬 المحرك الوراثي (V97)</button>
                <button type="button" onclick="document.getElementById('v103-modal').classList.add('hidden');window.v95OpenOracle&&v95OpenOracle()" class="py-2 px-2 rounded-xl bg-indigo-500/15 border border-indigo-400/35 text-indigo-200 font-bold">🔮 العرّاف (V95)</button>
                <button type="button" onclick="document.getElementById('v103-modal').classList.add('hidden');window.openV88TempLinksModal&&openV88TempLinksModal()" class="py-2 px-2 rounded-xl bg-teal-500/15 border border-teal-400/35 text-teal-200 font-bold">🔗 روابط مؤقتة (V88)</button>
                <button type="button" onclick="document.getElementById('v103-modal').classList.add('hidden');window.openV109ErpModal&&openV109ErpModal()" class="py-2 px-2 rounded-xl bg-amber-500/20 border border-amber-400/45 text-amber-200 font-bold">🏦 نواة التسيير ERP (V109)</button>
                <button type="button" onclick="document.getElementById('v103-modal').classList.add('hidden');window.openV109GammaMindModal&&openV109GammaMindModal()" class="py-2 px-2 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/45 text-fuchsia-200 font-bold">🧠 غاما × ضمير (V109)</button>
                <button type="button" onclick="document.getElementById('v103-modal').classList.add('hidden');window.openV104CatalogModal&&openV104CatalogModal()" class="py-2 px-2 rounded-xl bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-bold">🌐 كتالوج RNFC وتكوين (V109)</button>
                <button type="button" onclick="document.getElementById('v103-modal').classList.add('hidden');window.openV96AllAppsHub&&openV96AllAppsHub()" class="py-2 px-2 rounded-xl bg-white/10 border border-white/20 text-white font-bold">🧩 كل التطبيقات (38)</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    m.classList.remove("hidden");
  };

  function mountFab() {
    if (isPortal() || document.getElementById("v103-fab")) return;
    const b = document.createElement("button");
    b.id = "v103-fab";
    b.type = "button";
    b.onclick = () => window.openV103BriefingModal();
    b.style.cssText = "position:fixed;bottom:100px;left:16px;z-index:9945;display:flex;align-items:center;gap:6px;padding:8px 13px;border-radius:999px;background:linear-gradient(135deg,#0ea5e9,#6366f1);color:#fff;font-family:inherit;font-size:11px;font-weight:900;border:1px solid rgba(255,255,255,.35);box-shadow:0 8px 24px rgba(99,102,241,.4);cursor:pointer";
    b.innerHTML = '<span>✨</span><span>ملخّص القيادة · V109</span>';
    document.body.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(mountFab, 600));
  else setTimeout(mountFab, 600);

  // Voice hook
  setTimeout(() => {
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v103VoiceHook) {
      window.__v103VoiceHook = true;
      const orig = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (raw) {
        if (/ملخص الصباح|ملخص القيادة|تقرير القيادة|المعجزه|المعجزة/.test(String(raw || ""))) {
          window.openV103BriefingModal();
          window.v103SpeakBrief();
          return;
        }
        return orig(raw);
      };
    }
  }, 1600);
})();
