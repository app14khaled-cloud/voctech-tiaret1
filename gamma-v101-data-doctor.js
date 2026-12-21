/* Gamma V101 — Data Doctor (طبيب البيانات): فحص جودة شامل + إصلاحات مقترحة بمعاينة + لقطة أمان قبل التطبيق + تراجع فوري. للمدير فقط. */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safe = fn => { try { return fn(); } catch (e) { console.warn("[v101]", e); } };
  const S = () => (typeof state !== "undefined" && state) || {};
  const admin = () => typeof currentUser !== "undefined" && currentUser && currentUser.role === "admin";
  const toLat = v => String(v ?? "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776).replace(/[٫,]/g, ".");
  const toNum = v => Math.max(0, Number(toLat(v)) || 0);
  const clean = s => String(s ?? "").replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u0640]/g, "").replace(/\s+/g, " ").trim();
  const key = s => clean(s).replace(/[\u064B-\u065F\u0670]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();
  let undoCopy = null, findings = [];

  function scan() {
    const st = S(), staff = Array.isArray(st.staff) ? st.staff : [], inst = Array.isArray(st.institutions) ? st.institutions : [], F = [];
    const dirty = [...staff, ...inst].filter(x => typeof x.name === "string" && x.name !== clean(x.name));
    F.push({ id: "names", t: "تنظيف الأسماء (مسافات زائدة، تطويل، رموز مخفية)", items: dirty, fixable: true, safe: true, fix: () => dirty.forEach(x => { x.name = clean(x.name); }) });
    const badH = staff.filter(x => ["requiredHours", "completedHours"].some(k => typeof x[k] !== "number" || !isFinite(x[k]) || x[k] < 0));
    F.push({ id: "hours", t: "ساعات غير رقمية أو سالبة (تُحوَّل: الأرقام الهندية والفاصلة العشرية مدعومة)", items: badH, fixable: true, safe: true, fix: () => badH.forEach(x => { x.requiredHours = toNum(x.requiredHours); x.completedHours = toNum(x.completedHours); }) });
    const groups = new Map();
    staff.forEach(x => { const k = key(x.name) + "|" + x.instId; if (key(x.name)) groups.set(k, (groups.get(k) || []).concat(x)); });
    const dupGroups = [...groups.values()].filter(g => g.length > 1);
    const drop = dupGroups.flatMap(g => { const keep = g.reduce((b, x) => (toNum(x.completedHours) > toNum(b.completedHours) ? x : b), g[0]); return g.filter(x => x !== keep); });
    F.push({ id: "dups", t: "تكرار (نفس الاسم في نفس المؤسسة): يُبقى السجل الأعلى إنجازاً ويُحذف الباقي", items: drop, fixable: true, safe: false, fix: () => { const s = new Set(drop); st.staff = st.staff.filter(x => !s.has(x)); } });
    const ids = new Set(inst.map(i => i.id));
    F.push({ id: "orphans", t: "أساتذة/عمال بلا مؤسسة صالحة (يحتاجون قراراً منك)", items: staff.filter(x => !ids.has(x.instId)), fixable: false });
    F.push({ id: "odd", t: "ساعات منجزة تفوق المطلوبة بنصف مرة فأكثر (تحقق من الإدخال)", items: staff.filter(x => toNum(x.requiredHours) > 0 && toNum(x.completedHours) > toNum(x.requiredHours) * 1.5), fixable: false });
    const ik = new Map(); inst.forEach(i => ik.set(key(i.name), (ik.get(key(i.name)) || []).concat(i)));
    F.push({ id: "idup", t: "مؤسسات بأسماء متطابقة", items: [...ik.values()].filter(g => g.length > 1).flat(), fixable: false });
    return F;
  }
  const score = F => { const st = S(), total = (st.staff || []).length + (st.institutions || []).length; const bad = new Set(F.flatMap(f => f.items)).size; return total ? Math.round(100 * (1 - Math.min(1, bad / total))) : 100; };

  const style = document.createElement("style");
  style.textContent = `.v101-card{border:1px solid rgba(74,222,128,.4);background:rgba(74,222,128,.06);border-radius:16px;padding:14px;margin-bottom:12px;direction:rtl;color:#e2e8f0}
  .v101-card h3{margin:0 0 8px;font-weight:800;font-size:15px}.v101-r{font-size:12.5px;line-height:1.9}.v101-row{border-top:1px solid #1e293b;padding:7px 0}
  .v101-row small{color:#94a3b8;display:block}.v101-b{background:#15803d;color:#fff;border:0;border-radius:8px;padding:6px 12px;font:inherit;font-size:12px;cursor:pointer;margin-inline-end:6px}.v101-b.sec{background:#334155}
  .v101-score{display:inline-block;font-size:22px;font-weight:800;margin-inline-start:8px}`;
  document.head.appendChild(style);

  function card() {
    const host = $("#tab-settings"); let c = $("#v101-doc");
    if (!host || !admin()) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement("section"); c.id = "v101-doc"; c.className = "v101-card"; host.prepend(c); c.addEventListener("click", onClick); }
    findings = scan();
    const sc = score(findings), col = sc >= 90 ? "#4ade80" : sc >= 70 ? "#fbbf24" : "#f87171", issues = findings.reduce((a, f) => a + f.items.length, 0);
    c.innerHTML = `<h3>🩺 طبيب البيانات <span class="v101-score" style="color:${col}">${sc}%</span> <small style="opacity:.6;font-weight:400">صحة البيانات</small></h3><div class="v101-r">
      ${issues ? findings.filter(f => f.items.length).map(f => `<div class="v101-row">${f.fixable ? `<label><input type="checkbox" data-id="${f.id}" ${f.safe ? "checked" : ""}> ` : ""}<b>${f.items.length}</b> — ${esc(f.t)}${f.fixable ? "</label>" : ""}${f.safe === false ? ' <b style="color:#f87171">⚠ حذف سجلات</b>' : ""}<small>${f.items.slice(0, 4).map(x => esc(x.name || x.id || "—")).join(" • ")}${f.items.length > 4 ? " …" : ""}</small></div>`).join("") : '<span style="color:#4ade80">✅ لا مشاكل: بياناتك نظيفة.</span>'}
      <div style="margin-top:8px"><button class="v101-b" data-a="rescan">↻ إعادة الفحص</button>${findings.some(f => f.fixable && f.items.length) ? '<button class="v101-b" data-a="apply">⚡ طبّق المحدد</button>' : ""}${undoCopy ? '<button class="v101-b sec" data-a="undo">↶ تراجع عن آخر إصلاح</button>' : ""}</div></div>`;
  }
  function onClick(e) {
    const a = e.target.dataset.a; if (!a || !admin()) return;
    if (a === "rescan") card();
    else if (a === "apply") {
      const ids = [...document.querySelectorAll("#v101-doc input[type=checkbox]:checked")].map(i => i.dataset.id), todo = findings.filter(f => ids.includes(f.id) && f.items.length);
      if (!todo.length) return alert("لم تحدد إصلاحاً.");
      if (!confirm("سيُطبَّق:\n" + todo.map(f => `• ${f.items.length} — ${f.t}`).join("\n") + "\n\nتُحفظ لقطة أمان قبل التنفيذ (وتُحذف أقدم لقطة إن امتلأت الثماني) ويمكنك التراجع. متابعة؟")) return;
      const st = S(); undoCopy = JSON.stringify({ staff: st.staff, institutions: st.institutions });
      if (typeof saveManualSnapshot === "function") safe(() => saveManualSnapshot("قبل الإصلاح التلقائي"));
      todo.forEach(f => safe(f.fix));
      safe(() => typeof saveState === "function" && saveState());
      safe(() => typeof addLog === "function" && addLog(`طبيب البيانات: ${todo.map(f => `${f.id}×${f.items.length}`).join("، ")}`));
      safe(() => typeof renderAll === "function" && renderAll());
      card(); safe(() => typeof showToast === "function" && showToast("تم الإصلاح — يمكنك التراجع من البطاقة"));
    } else if (a === "undo" && undoCopy && confirm("إلغاء آخر إصلاح واسترجاع الوضع السابق؟")) {
      const st = S(), c = JSON.parse(undoCopy); st.staff = c.staff; st.institutions = c.institutions; undoCopy = null;
      safe(() => typeof saveState === "function" && saveState()); safe(() => typeof addLog === "function" && addLog("طبيب البيانات: تراجع عن الإصلاح"));
      safe(() => typeof renderAll === "function" && renderAll()); card();
    }
  }
  if (typeof window.switchTab === "function") { const o = window.switchTab; window.switchTab = function (t) { const r = o.apply(this, arguments); if (t === "settings") safe(card); return r; }; }
  setTimeout(() => safe(card), 1600);
  window.__v101 = { scan, score, clean, key };
})();
