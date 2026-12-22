/* Gamma V100 — Time Machine (آلة الزمن): قارن أي لقطة محفوظة بالوضع الحالي قبل أي استعادة. طبقة مستقلة لا تعدّل بيانات النظام. */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = v => Math.max(0, Number(v) || 0);
  const safe = fn => { try { return fn(); } catch (e) { console.warn("[v100]", e); } };
  const S = () => (typeof state !== "undefined" && state) || {};
  const snaps = () => (typeof getSnapshots === "function" ? getSnapshots() : []);
  const iname = (st, id) => (st.institutions || []).find(i => i.id === id)?.name || "—";
  const tot = st => { const a = st.staff || []; return { n: a.length, req: a.reduce((t, x) => t + num(x.requiredHours), 0), done: a.reduce((t, x) => t + num(x.completedHours), 0), inst: (st.institutions || []).length, arch: (st.archive || []).length }; };
  let lastRows = [];

  function diff(old, cur) {
    const rows = [], om = new Map((old.staff || []).map(x => [x.id, x])), cm = new Map((cur.staff || []).map(x => [x.id, x]));
    cm.forEach((x, id) => {
      const o = om.get(id);
      if (!o) return rows.push(["جديد", "موظف", x.name, iname(cur, x.instId), `${num(x.completedHours)}/${num(x.requiredHours)} س`]);
      const ch = [];
      [["name", "الاسم"], ["role", "الصفة"], ["specialty", "التخصص"]].forEach(([k, l]) => { if ((o[k] || "") !== (x[k] || "")) ch.push(`${l}: ${o[k] || "—"} ← ${x[k] || "—"}`); });
      if (o.instId !== x.instId) ch.push(`المؤسسة: ${iname(old, o.instId)} ← ${iname(cur, x.instId)}`);
      if (num(o.requiredHours) !== num(x.requiredHours)) ch.push(`المطلوبة: ${num(o.requiredHours)} ← ${num(x.requiredHours)}`);
      if (num(o.completedHours) !== num(x.completedHours)) ch.push(`المنجزة: ${num(o.completedHours)} ← ${num(x.completedHours)}`);
      if (ch.length) rows.push(["معدّل", "موظف", x.name, iname(cur, x.instId), ch.join(" • ")]);
    });
    om.forEach((o, id) => { if (!cm.has(id)) rows.push(["محذوف", "موظف", o.name, iname(old, o.instId), `${num(o.completedHours)}/${num(o.requiredHours)} س`]); });
    const oi = new Map((old.institutions || []).map(x => [x.id, x])), ci = new Map((cur.institutions || []).map(x => [x.id, x]));
    ci.forEach((x, id) => {
      const o = oi.get(id);
      if (!o) return rows.push(["جديد", "مؤسسة", x.name, "", ""]);
      const ch = [];
      if ((o.name || "") !== (x.name || "")) ch.push(`الاسم: ${o.name} ← ${x.name}`);
      if (num(o.capTheory) !== num(x.capTheory)) ch.push(`الطاقة النظرية: ${num(o.capTheory)} ← ${num(x.capTheory)}`);
      if (ch.length) rows.push(["معدّل", "مؤسسة", x.name, "", ch.join(" • ")]);
    });
    oi.forEach((o, id) => { if (!ci.has(id)) rows.push(["محذوف", "مؤسسة", o.name, "", ""]); });
    return rows;
  }

  const style = document.createElement("style");
  style.textContent = `.v100-card{border:1px solid rgba(250,204,21,.4);background:rgba(250,204,21,.06);border-radius:16px;padding:14px;margin-bottom:12px;direction:rtl;color:#e2e8f0}
  .v100-card h3{margin:0 0 8px;font-weight:800;font-size:15px}.v100-r{font-size:12.5px;line-height:2}.v100-card select{background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:5px;max-width:100%}
  .v100-b{background:#a16207;color:#fff;border:0;border-radius:8px;padding:5px 10px;font:inherit;font-size:12px;cursor:pointer;margin-inline-end:6px}
  .v100-chip{display:inline-block;background:#0f172a;border:1px solid #334155;border-radius:999px;padding:2px 10px;margin:2px;font-size:12px}
  .v100-t{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px}.v100-t td,.v100-t th{padding:5px 7px;border-bottom:1px solid #1e293b;text-align:right}.v100-t th{color:#94a3b8}
  .v100-new{color:#4ade80}.v100-del{color:#f87171}.v100-mod{color:#fbbf24}`;
  document.head.appendChild(style);

  let sig = "";
  const allowed = () => !(typeof isPortal === "function" && isPortal()) && !(typeof currentUser !== "undefined" && currentUser && currentUser.instScope);
  function card() {
    const host = $("#tab-settings"); if (!host) return;
    if (!allowed()) { const o = $("#v100-tm"); if (o) o.remove(); sig = ""; return; }
    const L = snaps(), nsig = L.length + "|" + (L[0]?.time || ""); let c = $("#v100-tm");
    if (c && nsig === sig) return;
    if (!c) { c = document.createElement("section"); c.id = "v100-tm"; c.className = "v100-card"; host.prepend(c); c.addEventListener("click", onClick); }
    sig = nsig;
    c.innerHTML = `<h3>⏱ آلة الزمن — ماذا تغيّر؟</h3><div class="v100-r">${L.length ? `<select id="v100-sel">${L.map((s, i) => `<option value="${i}">${esc(s.label)} — ${esc(s.time)}</option>`).join("")}</select> <button class="v100-b" data-a="cmp">قارن مع الوضع الحالي</button>` : "لا توجد لقطات بعد — احفظ لقطة لتتمكن من المقارنة لاحقاً."}<button class="v100-b" data-a="snap">📸 لقطة الآن</button></div><div id="v100-out"></div>`;
  }
  function onClick(e) {
    const a = e.target.dataset.a; if (!a || !allowed()) return;
    if (a === "snap") {
      if (snaps().length >= 8 && !confirm("اللقطات ممتلئة (8): ستُحذف أقدم لقطة. متابعة؟")) return;
      if (typeof saveManualSnapshot === "function") safe(() => saveManualSnapshot("لقطة يدوية " + new Date().toLocaleDateString("ar-DZ")));
      safe(() => { sig = ""; card(); });
    } else if (a === "cmp") {
      const s = snaps()[+$("#v100-sel").value], out = $("#v100-out");
      if (!s || !s.data) { out.innerHTML = `<div class="v100-r">هذه اللقطة لا تحوي بيانات قابلة للمقارنة.</div>`; return; }
      const cur = S(), A = tot(s.data), B = tot(cur), rows = (lastRows = diff(s.data, cur));
      const pc = t => (t.req ? Math.round(Math.min(t.done, t.req) / t.req * 100) : 0), sg = n => (n > 0 ? "+" : "") + n;
      const cls = { "جديد": "v100-new", "محذوف": "v100-del", "معدّل": "v100-mod" };
      out.innerHTML = `<div class="v100-r"><span class="v100-chip">الموظفون: ${A.n} ← ${B.n} (${sg(B.n - A.n)})</span><span class="v100-chip">الساعات المنجزة: ${A.done} ← ${B.done} (${sg(B.done - A.done)})</span><span class="v100-chip">الإنجاز: ${pc(A)}% ← ${pc(B)}%</span><span class="v100-chip">المؤسسات: ${A.inst} ← ${B.inst}</span><span class="v100-chip">الأرشيف: ${A.arch} ← ${B.arch}</span></div>
        ${rows.length ? `<table class="v100-t"><thead><tr><th>التغيير</th><th>النوع</th><th>الاسم</th><th>المؤسسة</th><th>التفاصيل</th></tr></thead><tbody>${rows.slice(0, 80).map(r => `<tr><td class="${cls[r[0]] || ""}">${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td><td>${esc(r[4])}</td></tr>`).join("")}</tbody></table>${rows.length > 80 ? `<div class="v100-r">عُرض أول 80 من ${rows.length} — صدّر CSV للقائمة الكاملة.</div>` : ""}<button class="v100-b" data-a="csv" style="margin-top:8px">⬇ تصدير CSV</button>` : `<div class="v100-r">✅ لا فروق: الوضع الحالي مطابق لهذه اللقطة.</div>`}`;
    } else if (a === "csv" && typeof downloadBlob === "function") {
      const g = v => { const t = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
      downloadBlob("\uFEFF" + [["التغيير", "النوع", "الاسم", "المؤسسة", "التفاصيل"], ...lastRows].map(r => r.map(g).join(",")).join("\n"), "voctech-changes.csv", "text/csv;charset=utf-8;");
    }
  }
  if (typeof window.switchTab === "function") { const o = window.switchTab; window.switchTab = function (t) { const r = o.apply(this, arguments); if (t === "settings") safe(card); return r; }; }
  if (typeof window.renderSnapshots === "function") { const o = window.renderSnapshots; window.renderSnapshots = function () { const r = o.apply(this, arguments); safe(card); return r; }; }
  setTimeout(() => safe(card), 1500);
  window.__v100 = { diff, tot };
})();
