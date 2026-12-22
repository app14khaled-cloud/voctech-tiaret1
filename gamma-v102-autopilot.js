/* Gamma V102 — Weekly Autopilot (الطيار الآلي): يحوّل البيانات إلى خطة أسبوع مرتبة + قائمة متابعة محفوظة + رسائل رسمية جاهزة للطباعة. طبقة مستقلة للقراءة فقط. */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safe = fn => { try { return fn(); } catch (e) { console.warn("[v102]", e); } };
  const S = () => (typeof state !== "undefined" && state) || {};
  const toNum = v => Math.max(0, Number(String(v ?? "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[٫,]/g, ".")) || 0);
  const DK = "v102_done";
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const week = () => { const d = new Date(), t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, "0")}`; };
  const fmt = d => d.toLocaleDateString("ar-DZ", { year: "numeric", month: "long", day: "numeric" });
  let cur = null, fr = 30;

  function plan() {
    const s = S(), staff = s.staff || [], insts = (s.institutions || []).filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
    const mem = (() => { try { const r = window.__v106 && window.__v106.analyze(); return new Map((r ? r.out : []).map(x => [x.id, x])); } catch { return new Map(); } })();
    const rows = insts.map(i => {
      const a = staff.filter(x => x.instId === i.id).map(x => ({ n: x.name, req: toNum(x.requiredHours), done: toNum(x.completedHours) }));
      const req = a.reduce((t, x) => t + x.req, 0), done = a.reduce((t, x) => t + x.done, 0), late = a.filter(x => x.done < x.req);
      const gap = req ? 1 - Math.min(1, done / req) : 0, base = a.length ? Math.round(gap * 70 + (late.length / a.length) * 30) : 100, mf = mem.get(i.id), score = a.length ? Math.min(100, base + (mf ? (mf.trend === "declining" ? 15 : 0) + (mf.chronic ? 10 : 0) : 0)) : 100;
      return { i, a, req, done, late: late.sort((p, q) => (q.req - q.done) - (p.req - p.done)), score, mf, pct: req ? Math.round(Math.min(1, done / req) * 100) : 0 };
    });
    const items = rows.filter(r => !r.a.length || r.score >= 25).sort((p, q) => q.score - p.score).slice(0, 8).map(r => ({
      id: r.i.id, inst: r.i.name, score: r.score, letter: r.a.length > 0, row: r,
      kind: !r.a.length ? "بيانات" : r.score >= 50 ? "زيارة" : "مراسلة",
      text: !r.a.length ? "لم تُسجَّل بيانات أساتذتها: المطالبة بإرسال الوضعية" : `${r.score >= 50 ? "زيارة ميدانية" : "اتصال ومراسلة"}: إنجاز ${r.pct}% و${r.late.length} متأخرين (أكبرهم عجزاً: ${r.late.slice(0, 3).map(x => `${x.n} −${x.req - x.done}س`).join("، ")})${r.mf ? ` • ذاكرة القطاع: ${r.mf.trend === "declining" ? `متراجعة (المتوقع القادم ≈ ${r.mf.next}%)` : r.mf.chronic ? "مزمنة التأخر" : "في تحسن"}` : ""}`
    }));
    const quick = staff.map(x => ({ n: x.name, inst: (insts.find(i => i.id === x.instId) || {}).name, d: toNum(x.requiredHours) - toNum(x.completedHours), req: toNum(x.requiredHours) }))
      .filter(x => x.inst && x.req > 0 && x.d > 0 && x.d <= 4).sort((p, q) => p.d - q.d).slice(0, 10);
    const T = rows.reduce((t, r) => ({ req: t.req + r.req, done: t.done + r.done }), { req: 0, done: 0 });
    return { items, quick, wk: week(), pct: T.req ? Math.round(Math.min(1, T.done / T.req) * 100) : 0, n: staff.length, req: T.req, done: T.done };
  }

  const style = document.createElement("style");
  style.textContent = `.v102-card{border:1px solid rgba(244,114,182,.45);background:rgba(244,114,182,.06);border-radius:16px;padding:14px;margin-bottom:12px;direction:rtl;color:#e2e8f0}
  .v102-card h3{margin:0 0 6px;font-weight:800;font-size:15px}.v102-r{font-size:12.5px;line-height:1.9}.v102-row{border-top:1px solid #1e293b;padding:7px 0;display:flex;gap:8px;align-items:flex-start}
  .v102-tag{font-size:11px;border-radius:999px;padding:1px 9px;white-space:nowrap}.v102-visit{background:#7f1d1d}.v102-mail{background:#78350f}.v102-data{background:#1e3a8a}
  .v102-b{background:#be185d;color:#fff;border:0;border-radius:8px;padding:6px 12px;font:inherit;font-size:12px;cursor:pointer;margin:6px 6px 0 0}.v102-bar{height:7px;background:#0f172a;border-radius:6px;overflow:hidden;margin:4px 0}.v102-bar i{display:block;height:100%;background:#f472b6}
  #v102-sheet{display:none}@media print{body.v102-printing>*:not(#v102-sheet){display:none!important}body.v102-printing #v102-sheet{display:block!important;background:#fff;color:#000;direction:rtl;font-size:14px;line-height:2}
  .v102-letter{page-break-after:always;padding:24px}.v102-letter:last-child{page-break-after:auto}.v102-letter table{width:100%;border-collapse:collapse;margin:10px 0}.v102-letter td,.v102-letter th{border:1px solid #555;padding:4px 8px;text-align:right}}`;
  document.head.appendChild(style);

  const allowed = () => !(typeof isPortal === "function" && isPortal()) && !(typeof currentUser !== "undefined" && currentUser && currentUser.instScope);
  function card() {
    const host = $("#tab-dashboard"); if (!host) return;
    if (!allowed()) { const o = $("#v102-ap"); if (o) o.remove(); return; }
    let c = $("#v102-ap"); if (!c) { c = document.createElement("section"); c.id = "v102-ap"; c.className = "v102-card"; host.prepend(c); c.addEventListener("click", onClick); c.addEventListener("change", onTick); }
    const p = (cur = plan()), done = load(DK, {}), tot = p.items.length + p.quick.length, ok = [...p.items.map(x => x.id), ...p.quick.map(x => "q|" + x.n)].filter(id => done[p.wk + "|" + id]).length;
    c.innerHTML = `<h3>🚀 الطيار الآلي — خطة الأسبوع ${esc(p.wk)}</h3><div class="v102-r">${p.n ? `${p.items.length} مؤسسة تحتاج تدخلاً • ${p.quick.length} حالة قريبة من الإكمال (≤4 ساعات) • إنجاز القطاع <b>${p.pct}%</b>` : "لا بيانات أساتذة بعد."}
      ${tot ? `<div class="v102-bar"><i style="width:${Math.round(ok / tot * 100)}%"></i></div>أُنجز ${ok} من ${tot} هذا الأسبوع` : ""}
      ${p.items.length ? `<div style="margin:6px 0">🔮 لو أغلقتَ <b id="v102-fv">${fr}%</b> من عجز المؤسسات المرصودة: <input type="range" id="v102-f" min="10" max="60" step="5" value="${fr}" style="vertical-align:middle"> إنجاز القطاع <b id="v102-fo">${esc(sim(p))}</b> <small style="opacity:.7">(افتراض منك وليس توقعاً)</small></div>` : ""}
      ${p.items.map(x => `<div class="v102-row"><input type="checkbox" data-k="${esc(x.id)}" ${done[p.wk + "|" + x.id] ? "checked" : ""}><span class="v102-tag v102-${x.kind === "زيارة" ? "visit" : x.kind === "مراسلة" ? "mail" : "data"}">${x.kind}</span><div><b>${esc(x.inst)}</b> — ${esc(x.text)}</div></div>`).join("")}
      ${p.quick.length ? `<div style="margin-top:8px"><b>🎯 مكاسب سريعة</b> (حصص تعويضية قصيرة تغلق الملف):</div>${p.quick.map(x => `<div class="v102-row"><input type="checkbox" data-k="q|${esc(x.n)}" ${done[p.wk + "|q|" + x.n] ? "checked" : ""}><div>${esc(x.n)} — ${esc(x.inst)} (تبقّى ${x.d} س)</div></div>`).join("")}` : ""}
      <button class="v102-b" data-a="letters">✉ طباعة رسائل المتابعة (${p.items.filter(x => x.letter).length})</button><button class="v102-b" data-a="csv">⬇ CSV</button><button class="v102-b" data-a="refresh">↻ تحديث</button></div>`;
  }
  const sim = p => { const gap = p.items.filter(x => x.row).reduce((t, x) => t + x.row.late.reduce((q, l) => q + (l.req - l.done), 0), 0); return p.req ? `${p.pct}% ← ${Math.round(Math.min(1, (p.done + gap * fr / 100) / p.req) * 100)}%` : ""; };
  function onTick(e) { const k = e.target.dataset.k; if (!k || !cur) return; const d = load(DK, {}); d[cur.wk + "|" + k] = e.target.checked; Object.keys(d).forEach(x => { if (!d[x] || !x.startsWith(cur.wk)) delete d[x]; }); safe(() => localStorage.setItem(DK, JSON.stringify(d))); safe(card); }
  function onClick(e) {
    const a = e.target.dataset.a; if (!a || !cur || !allowed()) return;
    if (a === "refresh") card();
    else if (a === "csv" && typeof downloadBlob === "function") {
      const g = v => { const t = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
      const L = [["الأسبوع", "الأولوية", "المؤسسة/الاسم", "الإجراء", "المسؤول", "الأجل", "الحالة"], ...cur.items.map(x => [cur.wk, x.kind, x.inst, x.text, "", "", ""]), ...cur.quick.map(x => [cur.wk, "مكسب سريع", x.n + " — " + x.inst, `تبقّى ${x.d} ساعة`, "", "", ""])];
      downloadBlob("\uFEFF" + L.map(r => r.map(g).join(",")).join("\n"), `خطة-${cur.wk}.csv`, "text/csv;charset=utf-8;");
    } else if (a === "letters") {
      const due = new Date(Date.now() + 7 * 864e5), org = esc(S().settings?.orgHeader || "مديرية التكوين والتعليم المهنيين لولاية تيارت");
      let h = $("#v102-sheet"); if (!h) { h = document.createElement("div"); h.id = "v102-sheet"; document.body.appendChild(h); }
      h.innerHTML = cur.items.filter(x => x.letter).map(x => { const r = x.row; return `<div class="v102-letter"><div style="text-align:center">الجمهورية الجزائرية الديمقراطية الشعبية<br>وزارة التكوين والتعليم المهنيين<br><b>${org}</b></div>
        <div style="display:flex;justify-content:space-between"><span>الرقم: ........ / ${new Date().getFullYear()}</span><span>تيارت في: ${esc(fmt(new Date()))}</span></div>
        <p><b>إلى السيد(ة): مدير(ة) ${esc(x.inst)}</b></p><p><b>الموضوع: متابعة الحجم الساعي للأساتذة والعمال.</b></p><p>تحية طيبة وبعد،</p>
        <p>بعد الاطلاع على الوضعية المسجلة لمؤسستكم، تبيّن أن نسبة الإنجاز بلغت <b>${r.pct}%</b> (${r.done} ساعة منجزة من ${r.req} مطلوبة)، وأن الحالات التالية تستدعي المتابعة:</p>
        <table><tr><th>الاسم</th><th>المطلوبة</th><th>المنجزة</th><th>العجز</th></tr>${r.late.slice(0, 12).map(l => `<tr><td>${esc(l.n)}</td><td>${l.req}</td><td>${l.done}</td><td>${l.req - l.done}</td></tr>`).join("")}</table>
        <p>لذا يُرجى اتخاذ ما يلزم لاستكمال الحصص المتأخرة وموافاتنا بالوضعية المحدَّثة في أجل أقصاه <b>${esc(fmt(due))}</b>.</p><p>تقبلوا فائق التقدير والاحترام.</p><p style="text-align:left">مدير التكوين والتعليم المهنيين</p></div>`; }).join("");
      document.body.classList.add("v102-printing"); print();
    }
  }
  document.addEventListener("input", e => { if (e.target.id === "v102-f" && cur) { fr = +e.target.value || 30; $("#v102-fv").textContent = fr + "%"; $("#v102-fo").textContent = sim(cur); } });
  addEventListener("afterprint", () => document.body.classList.remove("v102-printing"));
  if (typeof window.switchTab === "function") { const o = window.switchTab; window.switchTab = function (t) { const r = o.apply(this, arguments); if (t === "dashboard") safe(card); return r; }; }
  setTimeout(() => safe(card), 1800);
  window.__v102 = { plan, sim };
})();
