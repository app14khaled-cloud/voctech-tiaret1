/* Gamma V106 — Sector Memory (ذاكرة القطاع): تسجّل نسبة إنجاز كل مؤسسة أسبوعياً وتتعلم منها: المزمنة التأخر، المتراجعة (إنذار مبكر)، المتحسنة. طبقة مستقلة للقراءة فقط. */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safe = fn => { try { return fn(); } catch (e) { console.warn("[v106]", e); } };
  const S = () => (typeof state !== "undefined" && state) || {};
  const allowed = () => !(typeof isPortal === "function" && isPortal()) && !(typeof currentUser !== "undefined" && currentUser && currentUser.instScope);
  const toNum = v => Math.max(0, Number(String(v ?? "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[٫,]/g, ".")) || 0);
  const HK = "v106_hist", MAXW = 40;
  const load = () => { try { return JSON.parse(localStorage.getItem(HK)) || {}; } catch { return {}; } };
  const week = () => { const d = new Date(), t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, "0")}`; };
  const insts = st => (st.institutions || []).filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
  const pctMap = st => { const m = {}; insts(st).forEach(i => { const a = (st.staff || []).filter(x => x.instId === i.id); if (!a.length) return; const rq = a.reduce((t, x) => t + toNum(x.requiredHours), 0), dn = a.reduce((t, x) => t + toNum(x.completedHours), 0); if (rq > 0) m[i.id] = Math.round(Math.min(1, dn / rq) * 100); }); return m; };

  function record() {
    const h = load(); h[week()] = pctMap(S());
    Object.keys(h).sort().slice(0, -MAXW).forEach(k => delete h[k]);
    safe(() => localStorage.setItem(HK, JSON.stringify(h)));
  }
  function backfill() {
    const L = typeof getSnapshots === "function" ? getSnapshots().filter(s => s && s.data).reverse() : [], h = load();
    L.forEach((s, i) => { const k = "0S" + String(i).padStart(2, "0"); if (!h[k]) h[k] = pctMap(s.data); });
    safe(() => localStorage.setItem(HK, JSON.stringify(h))); return L.length;
  }
  const slope = ys => { const n = ys.length, mx = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n; let sxx = 0, sxy = 0; ys.forEach((y, i) => { sxx += (i - mx) ** 2; sxy += (i - mx) * (y - my); }); return sxx ? sxy / sxx : 0; };

  function analyze() {
    const st = S(), h = load(), keys = Object.keys(h).sort(), names = new Map(insts(st).map(i => [i.id, i.name]));
    const q1 = keys.map(k => { const v = Object.values(h[k]).sort((a, b) => a - b); return v.length >= 4 ? v[Math.floor((v.length - 1) * 0.25)] : null; });
    const out = [];
    names.forEach((name, id) => {
      const pts = keys.map((k, i) => ({ k, p: h[k][id], q: q1[i] })).filter(x => x.p != null);
      if (pts.length < 3) return;
      const ys = pts.map(x => x.p), last6 = ys.slice(-6), sl = slope(last6);
      const low = pts.filter(x => x.q != null && x.p <= x.q && x.p < 90).length, chronic = low / pts.length >= 0.6;
      const trend = sl <= -3 ? "declining" : sl >= 3 ? "improving" : "stable";
      if (chronic || trend !== "stable") out.push({ id, name, ys, sl, trend, chronic, last: ys[ys.length - 1], next: Math.max(0, Math.min(100, Math.round(ys[ys.length - 1] + sl))) });
    });
    return { out, weeks: keys.length };
  }
  const spark = ys => { const w = 70, hh = 22; return `<svg viewBox="0 0 ${w} ${hh}" width="70" height="22" style="vertical-align:middle"><polyline fill="none" stroke="#38bdf8" stroke-width="1.6" points="${ys.map((y, i) => `${(i / Math.max(1, ys.length - 1) * (w - 4) + 2).toFixed(1)},${(hh - 2 - y / 100 * (hh - 4)).toFixed(1)}`).join(" ")}"/></svg>`; };

  const style = document.createElement("style");
  style.textContent = `.v106-card{border:1px solid rgba(167,139,250,.45);background:rgba(167,139,250,.07);border-radius:16px;padding:14px;margin-bottom:12px;direction:rtl;color:#e2e8f0}
  .v106-card h3{margin:0 0 6px;font-weight:800;font-size:15px}.v106-r{font-size:12.5px;line-height:1.9}.v106-row{border-top:1px solid #1e293b;padding:6px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .v106-t{font-size:11px;border-radius:999px;padding:1px 9px;white-space:nowrap}.v106-d{background:#7f1d1d}.v106-c{background:#78350f}.v106-i{background:#14532d}
  .v106-b{background:#6d28d9;color:#fff;border:0;border-radius:8px;padding:5px 11px;font:inherit;font-size:12px;cursor:pointer;margin:6px 6px 0 0}`;
  document.head.appendChild(style);

  function card() {
    const host = $("#tab-dashboard"); let c = $("#v106-mem");
    if (!host || !allowed()) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement("section"); c.id = "v106-mem"; c.className = "v106-card"; host.prepend(c); c.addEventListener("click", onClick); }
    record();
    const { out, weeks } = analyze(), sev = x => (x.trend === "declining" ? 0 : x.chronic ? 1 : 2);
    out.sort((a, b) => sev(a) - sev(b) || a.last - b.last);
    c.innerHTML = `<h3>🧠 ذاكرة القطاع <small style="opacity:.6;font-weight:400">(${weeks} قياس محفوظ)</small></h3><div class="v106-r">
      ${weeks < 3 ? "تتعلم الذاكرة من 3 قياسات أسبوعية على الأقل (يُسجَّل قياس واحد كل أسبوع تفتح فيه لوحة التحكم)." : out.length ? "" : "✅ لا مؤسسات مزمنة التأخر ولا متراجعة بوضوح."}
      ${out.slice(0, 7).map(x => `<div class="v106-row"><span class="v106-t ${x.trend === "declining" ? "v106-d" : x.chronic ? "v106-c" : "v106-i"}">${x.trend === "declining" ? "متراجعة" : x.chronic ? "مزمنة" : "متحسنة"}</span><b>${esc(x.name)}</b> ${spark(x.ys)} <span>${x.ys.slice(-5).join("% ← ")}%${x.trend === "declining" ? ` <b style="color:#fca5a5">— المتوقع القادم ≈ ${x.next}%</b>` : ""}${x.chronic && x.trend !== "declining" ? " — بين أضعف 25% معظم الأسابيع" : ""}</span></div>`).join("")}
      ${out.length > 7 ? `<div>… و${out.length - 7} أخرى</div>` : ""}
      <button class="v106-b" data-a="fill">📥 تعبئة من اللقطات</button><button class="v106-b" data-a="csv">⬇ CSV</button></div>`;
  }
  function onClick(e) {
    const a = e.target.dataset.a; if (!a || !allowed()) return;
    if (a === "fill") { const n = backfill(); safe(() => typeof showToast === "function" && showToast(n ? `أُضيفت ${n} لقطات كقياسات سابقة` : "لا لقطات قابلة للاستعمال")); card(); }
    else if (a === "csv" && typeof downloadBlob === "function") {
      const h = load(), st = S(), nm = new Map(insts(st).map(i => [i.id, i.name])), keys = Object.keys(h).sort(), g = v => { const t = String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
      downloadBlob("\uFEFF" + [["المؤسسة", ...keys].map(g).join(","), ...[...nm].map(([id, n]) => [n, ...keys.map(k => h[k][id] ?? "")].map(g).join(","))].join("\n"), "voctech-sector-memory.csv", "text/csv;charset=utf-8;");
    }
  }
  if (typeof window.switchTab === "function") { const o = window.switchTab; window.switchTab = function (t) { const r = o.apply(this, arguments); if (t === "dashboard") safe(card); return r; }; }
  setTimeout(() => safe(card), 2000);
  window.__v106 = { analyze, record, backfill, week, slope };
})();
