/* Gamma V79 Modular Risk Radar & Data Quality Layer — learned from 001.zip */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => String(s || "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[٠-٩]/g, d => "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]).toLowerCase().trim();
  const num = v => Math.max(0, Number(v) || 0);
  const safe = fn => { try { return fn(); } catch (e) { console.warn("[v79]", e); } };

  const getState = () => {
    const s = (typeof state !== "undefined" && state) ? state : { staff: [], institutions: [] };
    const insts = (s.institutions || []).filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
    return { institutions: insts, staff: s.staff || [] };
  };

  function analyzeSector() {
    const { institutions, staff } = getState();
    const rows = institutions.map(i => {
      const a = staff.filter(x => x.instId === i.id);
      if (!a.length) return { i, n: 0, sc: 100, why: "لا أساتذة مسجّلون" };
      const rq = a.reduce((t, x) => t + num(x.requiredHours), 0);
      const dn = a.reduce((t, x) => t + num(x.completedHours), 0);
      const gap = rq ? 1 - Math.min(1, dn / rq) : 0;
      const late = a.filter(x => num(x.completedHours) < num(x.requiredHours)).length / a.length;
      const sc = Math.round(Math.min(100, gap * 65 + late * 35));
      return { i, n: a.length, sc, why: `فجوة ${Math.round(gap * 100)}% • ${Math.round(late * 100)}% متأخرون` };
    });

    const ids = new Set(institutions.map(i => i.id));
    const seen = new Map();
    let dup = 0;
    staff.forEach(x => {
      const k = norm(x.name) + "|" + x.instId;
      if (seen.has(k)) dup++;
      seen.set(k, 1);
    });

    return {
      rows,
      q: {
        orphan: staff.filter(x => !ids.has(x.instId)).length,
        odd: staff.filter(x => num(x.requiredHours) > 0 && num(x.completedHours) > num(x.requiredHours) * 1.5).length,
        noName: staff.filter(x => !String(x.name || "").trim()).length,
        dup
      }
    };
  }

  // Inject Obsidian Executive OS Radar Styles
  const st = document.createElement("style");
  st.textContent = `
    #v79-radar { border: 1px solid rgba(229,184,105,.32); background: rgba(14,22,39,.92); border-radius: 20px; padding: 14px; margin-bottom: 14px; direction: rtl; color: #f1f5f9; }
    .v79-grid { display: grid; grid-template-columns: repeat(9, 1fr); gap: 5px; margin: 10px 0; }
    .v79-cell { border-radius: 9px; padding: 9px 2px; text-align: center; font-size: 10.5px; font-weight: 800; color: #fff; cursor: pointer; border: 1px solid rgba(255,255,255,.12); transition: transform .15s ease; }
    .v79-cell:hover { transform: scale(1.06); outline: 1px solid #e5b869; }
    @media (max-width: 640px) { .v79-grid { grid-template-columns: repeat(5, 1fr); } }
  `;
  document.head.appendChild(st);

  function renderDashboardRadar() {
    const host = $("#tab-dashboard");
    if (!host) return;
    let c = $("#v79-radar");
    if (!c) {
      c = document.createElement("section");
      c.id = "v79-radar";
      host.prepend(c);
    }
    const { rows, q } = analyzeSector();
    const top = [...rows].sort((a, b) => b.sc - a.sc).filter(r => r.n).slice(0, 3);
    const none = rows.filter(r => !r.n).length;
    c.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <strong style="color:#e5b869;font-size:14px">📡 رادار مخاطر مؤسسات تيارت (${rows.length} مؤسسة)</strong>
        <button type="button" onclick="window.openV79RadarModal && openV79RadarModal()" style="padding:4px 10px;border-radius:10px;border:1px solid rgba(229,184,105,.45);background:rgba(229,184,105,.12);color:#e5b869;font-size:11px;font-weight:700;cursor:pointer">عرض التحليل الكامل</button>
      </div>
      <div class="v79-grid">
        ${rows.map(r => `<div class="v79-cell" style="background:hsl(${Math.round(135 - r.sc * 1.35)} 58% 33%)" title="${esc(r.i.name)}: ${r.sc}/100 — ${esc(r.why)}" data-id="${esc(r.i.id)}">${esc(r.i.code || "؟")}</div>`).join("")}
      </div>
      <div style="font-size:11.5px;line-height:1.9;color:#cbd5e1">
        ${none ? `<span style="color:#fbbf24">⚠ ${none} مؤسسة بلا أساتذة مسجّلين.</span> ` : ""}
        ${top.length ? `أعلى المخاطر: ${top.map(r => `<b style="color:#e5b869">${esc(r.i.name)}</b> (${r.sc}/100)`).join(" • ")}` : "لا بيانات أساتذة مستوردة بعد في هذه الجلسة."}<br>
        🧪 جودة البيانات: <b style="color:#f59e0b">${q.orphan}</b> بلا مؤسسة • <b style="color:#f59e0b">${q.odd}</b> ساعات تفوق 150% • <b style="color:#f59e0b">${q.dup}</b> تكرار محتمل • <b style="color:#f59e0b">${q.noName}</b> بلا اسم
      </div>
    `;
  }

  document.addEventListener("click", e => {
    const cell = e.target.closest(".v79-cell");
    if (cell && cell.dataset.id) {
      safe(() => {
        if (typeof switchTab === "function") switchTab("institutions");
        if (typeof openInstitutionProfile === "function") openInstitutionProfile(cell.dataset.id);
      });
    }
  });

  window.openV79RadarModal = function () {
    let m = $("#v79-radar-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v79-radar-modal";
      m.className = "fixed inset-0 z-[10100] bg-[#04070d]/92 backdrop-blur-lg flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    const { rows, q } = analyzeSector();
    const sorted = [...rows].sort((a, b) => b.sc - a.sc);
    m.innerHTML = `
      <div class="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#070b14] border border-[#e5b869]/40 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <div class="text-base font-extrabold text-[#e5b869]">📡 رادار المخاطر وجودة البيانات (V79)</div>
            <div class="text-[10.5px] text-slate-400">مراقبة ${rows.length} مؤسسة معتمدة (دون POF7A) + كشف السجلات الشاذة والمكررة واليتيمة</div>
          </div>
          <button type="button" onclick="document.getElementById('v79-radar-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>
        <div class="p-4 space-y-3 text-xs text-slate-200">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div class="rounded-xl bg-[#0e1627] border border-white/10 p-2.5"><div class="text-slate-400">بلا مؤسسة صالحة</div><div class="text-lg font-black text-amber-300">${q.orphan}</div></div>
            <div class="rounded-xl bg-[#0e1627] border border-white/10 p-2.5"><div class="text-slate-400">ساعات تفوق 150%</div><div class="text-lg font-black text-rose-300">${q.odd}</div></div>
            <div class="rounded-xl bg-[#0e1627] border border-white/10 p-2.5"><div class="text-slate-400">تكرار محتمل</div><div class="text-lg font-black text-sky-300">${q.dup}</div></div>
            <div class="rounded-xl bg-[#0e1627] border border-white/10 p-2.5"><div class="text-slate-400">سجلات بلا اسم</div><div class="text-lg font-black text-white">${q.noName}</div></div>
          </div>
          <div class="v79-grid">${sorted.map(r => `<div class="v79-cell" style="background:hsl(${Math.round(135 - r.sc * 1.35)} 58% 33%)" title="${esc(r.i.name)}: ${r.sc}/100 — ${esc(r.why)}" data-id="${esc(r.i.id)}">${esc(r.i.code || "؟")}<div style="font-size:8.5px;opacity:.85">${r.sc}</div></div>`).join("")}</div>
          <div class="rounded-2xl bg-[#0e1627] border border-white/10 p-3 max-h-60 overflow-y-auto">
            <table class="w-full text-[11px] border-collapse">
              <thead><tr class="text-slate-400 border-b border-white/10"><th class="p-1.5 text-right">المؤسسة</th><th class="p-1.5 text-right">الأساتذة</th><th class="p-1.5 text-right">المؤشر</th><th class="p-1.5 text-right">السبب</th></tr></thead>
              <tbody>
                ${sorted.map(r => `<tr class="border-b border-white/5"><td class="p-1.5 font-bold">${esc(r.i.name)}</td><td class="p-1.5">${r.n}</td><td class="p-1.5 font-black" style="color:hsl(${Math.round(135 - r.sc * 1.35)} 70% 58%)">${r.sc}/100</td><td class="p-1.5 text-slate-300">${esc(r.why)}</td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    m.classList.remove("hidden");
  };

  // Hook into renderAll safely
  if (typeof window.renderAll === "function") {
    const orig = window.renderAll;
    window.renderAll = function () {
      const r = orig.apply(this, arguments);
      safe(renderDashboardRadar);
      return r;
    };
  }

  // Hook into V73 Radial Brain quick strip
  const hookBrain = () => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v79BrainHooked) {
      window.__v79BrainHooked = true;
      const origOpen = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        origOpen();
        const modal = $("#v73-radial-modal");
        const strip = modal && modal.querySelector(".flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v79) {
          strip.dataset.v79 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('lab','openV79RadarModal')" class="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-[10.5px] text-rose-200 font-extrabold">📡 رادار المخاطر (V79)</button>`);
        }
      };
    }
  };

  // Voice trigger in pure Modern Standard Arabic
  const hookVoice = () => {
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v79VoiceHooked) {
      window.__v79VoiceHooked = true;
      const origCmd = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (rawCmd) {
        const cmd = String(rawCmd || "").trim();
        if (/رادار|مخاطر|جودة البيانات|سجلات يتيمة|تكرار/.test(cmd)) {
          window.openV79RadarModal();
          if (typeof voiceEmpSay === "function") voiceEmpSay("فتحتُ لك رادار المخاطر وفحص جودة البيانات لجميع مؤسسات تيارت يا خالد.", false);
          return;
        }
        return origCmd(rawCmd);
      };
    }
  };

  setTimeout(() => { safe(renderDashboardRadar); safe(hookBrain); safe(hookVoice); }, 450);
  window.__v79 = { analyzeSector, norm, renderDashboardRadar };
})();
