/* Gamma V105 — RNFC + Takwin February 2027 Session Catalog & Cloud Fusion
 * Loads ./data/rnfc_takwin_catalog.json (183 real Tiaret offers, 678 national specialties,
 * 24 branches, 16 RNFC sectors, 23 modes, 5 library.takwin.dz programs with Plan d'équipement).
 * Fuses directly into Gamma (window.v95SovereignAnswer) and provides 1-click Firestore sync & CSV export.
 */
(() => {
  if (window.__v104Loaded) return;
  window.__v104Loaded = true;

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const norm = (s) =>
    String(s ?? "")
      .toLowerCase()
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[ًٌٍَُِّْـ]/g, "")
      .trim();

  let CATALOG = null;
  let loadPromise = null;
  let activeTab = "tiaret";
  let searchQ = "";
  let filterCert = "";
  let filterMode = "";
  let filterBranch = "";

  const loadCatalog = () => {
    if (CATALOG) return Promise.resolve(CATALOG);
    if (loadPromise) return loadPromise;
    loadPromise = fetch("./data/rnfc_takwin_catalog.json?v=105")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          CATALOG = d;
          window.__v104Catalog = CATALOG;
        }
        return CATALOG;
      })
      .catch(() => null);
    return loadPromise;
  };

  // Preload silently in background so Gamma answers instantly
  setTimeout(() => { loadCatalog(); }, 600);

  window.v104SyncCatalogToCloud = async () => {
    const status = document.getElementById("v104-sync-status");
    const setStatus = (html) => { if (status) status.innerHTML = html; };
    const cat = await loadCatalog();
    if (!cat) {
      setStatus('<span class="text-rose-300">تعذّر تحميل ملف الكتالوج المحلي.</span>');
      return;
    }
    try {
      if (typeof firebase === "undefined" || !firebase.firestore) {
        setStatus('<span class="text-amber-300">السحابة (Firestore) غير متصلة حالياً. سجّل الدخول أولاً بحساب المشرف.</span>');
        return;
      }
      const user = firebase.auth && firebase.auth().currentUser;
      if (!user) {
        setStatus('<span class="text-amber-300">يرجى تسجيل الدخول بحساب المشرف قبل المزامنة إلى السحابة.</span>');
        return;
      }
      setStatus('<span class="text-sky-300">جارٍ رفع الكتالوج وعروض فيفري 2027 إلى السحابة...</span>');
      const db = firebase.firestore();
      await db.collection("gamma_knowledge_base").doc("tiaret_kb_main").set(
        {
          version: "V105",
          session: cat.meta?.session || "دورة فيفري 2027",
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedBy: user.email || "admin",
          meta: cat.meta || {},
          branches: cat.branches || [],
          tiaretOffers: cat.tiaretOffers || [],
          sectors: cat.sectors || [],
          modes: cat.modes || [],
          programComponents: cat.programComponents || [],
          libraryPrograms: cat.libraryPrograms || [],
          nationalSpecialtiesCount: (cat.nationalSpecialties || []).length,
        },
        { merge: true }
      );
      setStatus(
        `<span class="text-emerald-300">✅ تمت المزامنة بنجاح: ${esc(cat.meta?.tiaretTotalOffers || 0)} عرضاً لتيارت + ${esc(cat.meta?.nationalSpecialties || 0)} تخصصاً وطنياً في السحابة.</span>`
      );
    } catch (e) {
      setStatus(`<span class="text-rose-300">تعذّرت المزامنة: ${esc(e?.message || e)}</span>`);
    }
  };

  window.v105ExportTiaretOffersCSV = async () => {
    const cat = await loadCatalog();
    if (!cat || !Array.isArray(cat.tiaretOffers)) return;
    const rows = [
      ["رمز العرض", "رمز المؤسسة", "المؤسسة", "طبيعة المؤسسة", "رمز التخصص", "التخصص بالعربية", "التخصص بالفرنسية", "الشعبة", "الشهادة", "نمط التكوين", "المستوى المطلوب", "الداخلية", "تاريخ البداية", "تاريخ النهاية"],
      ...cat.tiaretOffers.map((o) => [
        o.id, o.ic, o.in, o.it, o.sc, o.sa, o.sf, o.br, o.c, o.m, o.l, o.b, o.sd, o.ed,
      ]),
    ];
    const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "tiaret_offers_feb2027_v105.csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300);
  };

  window.v104SetTab = (t) => {
    activeTab = t;
    document.querySelectorAll("[data-v104-tab]").forEach((b) => {
      const on = b.getAttribute("data-v104-tab") === t;
      b.className = on
        ? "px-3 py-1.5 rounded-xl bg-[#e5b869] text-[#060911] font-extrabold text-[11px] whitespace-nowrap"
        : "px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-bold text-[11px] whitespace-nowrap hover:bg-white/10";
    });
    window.v104RenderBody();
  };

  window.v105OnFilter = () => {
    const qEl = document.getElementById("v104-search");
    const cEl = document.getElementById("v105-cert");
    const mEl = document.getElementById("v105-mode");
    const bEl = document.getElementById("v105-branch");
    searchQ = qEl ? qEl.value : "";
    filterCert = cEl ? cEl.value : "";
    filterMode = mEl ? mEl.value : "";
    filterBranch = bEl ? bEl.value : "";
    window.v104RenderBody();
  };

  window.v104RenderBody = () => {
    const body = document.getElementById("v104-body");
    if (!body) return;
    if (!CATALOG) {
      body.innerHTML = '<div class="text-center text-slate-400 py-8 text-sm">جارٍ تحميل بيانات RNFC وعروض فيفري 2027...</div>';
      return;
    }
    const q = norm(searchQ);
    const meta = CATALOG.meta || {};

    if (activeTab === "tiaret") {
      const all = CATALOG.tiaretOffers || [];
      const filtered = all.filter((o) => {
        if (filterCert && o.c !== filterCert) return false;
        if (filterMode && o.m !== filterMode) return false;
        if (filterBranch && o.br !== filterBranch) return false;
        if (!q) return true;
        return norm(`${o.id} ${o.ic} ${o.in} ${o.sc} ${o.sa} ${o.sf} ${o.br} ${o.c} ${o.m} ${o.l}`).includes(q);
      });
      const shown = filtered.slice(0, 120);
      body.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] text-slate-300">
          <span>النتائج: <b class="text-[#f5d694]">${filtered.length}</b> من أصل <b>${all.length}</b> عرضاً في ولاية تيارت (${esc(meta.tiaretInstitutions || 30)} مؤسسة · بداية ${esc(all[0]?.sd || "2027-02-14")})</span>
          ${filtered.length > shown.length ? `<span class="text-amber-300">يُعرض أول ${shown.length} — استخدم البحث لتضييق النتيجة</span>` : ""}
        </div>
        <div class="grid gap-2 md:grid-cols-2">
          ${shown.map((o) => `
            <div class="p-3 rounded-xl bg-white/[0.04] border border-white/10 hover:border-[#e5b869]/40 transition">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-[12px] font-extrabold text-[#f5d694] leading-snug">${esc(o.sa || o.sf)}</div>
                  <div class="text-[10px] text-slate-400 font-mono" dir="ltr">${esc(o.sc)} — ${esc(o.sf)}</div>
                </div>
                <span class="px-2 py-0.5 rounded-lg bg-[#e5b869]/20 border border-[#e5b869]/40 text-[#f5d694] text-[10px] font-black shrink-0">${esc(o.c)}</span>
              </div>
              <div class="mt-2 text-[11px] text-slate-200 leading-snug">🏛️ <span class="text-slate-400 font-mono">${esc(o.ic)}</span> — ${esc(o.in)}</div>
              <div class="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                <span class="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-sky-200">${esc(o.m)}</span>
                <span class="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300">المستوى: ${esc(o.l)}</span>
                <span class="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300">الداخلية: ${esc(o.b || "لا")}</span>
                <span class="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-400/25 text-emerald-200 font-mono">${esc(o.sd)} → ${esc(o.ed)}</span>
              </div>
            </div>
          `).join("") || '<div class="col-span-2 text-center text-slate-400 py-8 text-sm">لا توجد عروض مطابقة للبحث.</div>'}
        </div>`;
      return;
    }

    if (activeTab === "national") {
      const all = CATALOG.nationalSpecialties || [];
      const filtered = all.filter((s) => {
        if (filterBranch && s.br !== filterBranch) return false;
        if (!q) return true;
        return norm(`${s.code} ${s.ar} ${s.fr} ${s.br}`).includes(q);
      });
      const shown = filtered.slice(0, 150);
      body.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] text-slate-300">
          <span>التخصصات الوطنية: <b class="text-[#f5d694]">${filtered.length}</b> من أصل <b>${all.length}</b> (عبر ${esc(meta.nationalTotalOffers || 0)} عرضاً في ${esc(meta.nationalWilayas || 58)} ولاية)</span>
          ${filtered.length > shown.length ? `<span class="text-amber-300">يُعرض أول ${shown.length}</span>` : ""}
        </div>
        <div class="grid gap-1.5 md:grid-cols-2">
          ${shown.map((s) => `
            <div class="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[11.5px] font-bold text-slate-100 truncate">${esc(s.ar || s.fr)}</div>
                <div class="text-[10px] text-slate-400 font-mono truncate" dir="ltr">${esc(s.code)} · ${esc(s.br)} · ${esc(s.fr)}</div>
              </div>
              <div class="flex items-center gap-1 shrink-0 text-[10px] font-bold">
                ${s.t > 0 ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">تيارت ${s.t}</span>` : ""}
                <span class="px-1.5 py-0.5 rounded bg-white/10 text-slate-200">وطنياً ${s.n}</span>
              </div>
            </div>
          `).join("")}
        </div>`;
      return;
    }

    if (activeTab === "branches") {
      const list = (CATALOG.branches || []).filter((b) => !q || norm(`${b.code} ${b.ar} ${b.fr}`).includes(q));
      body.innerHTML = `
        <div class="grid gap-2 md:grid-cols-2">
          ${list.map((b) => `
            <div class="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[12px] font-extrabold text-[#f5d694]">${esc(b.ar)}</div>
                <div class="text-[10px] text-slate-400 font-mono truncate" dir="ltr">${esc(b.code)} — ${esc(b.fr)}</div>
              </div>
              <div class="text-left shrink-0 text-[10.5px]">
                <div class="text-emerald-300 font-bold">تيارت: ${b.t}</div>
                <div class="text-slate-300">وطنياً: ${b.n}</div>
              </div>
            </div>
          `).join("")}
        </div>`;
      return;
    }

    if (activeTab === "modes") {
      const list = (CATALOG.modes || []).filter((m) => !q || norm(JSON.stringify(m)).includes(q));
      body.innerHTML = `<div class="grid gap-2 md:grid-cols-2">
        ${list.map((m) => `
          <div class="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11.5px] text-slate-100">
            <div class="font-bold text-[#f5d694]">${esc(m.ar || m.name || m)}</div>
            ${m.fr ? `<div class="text-[10px] text-slate-400 font-mono" dir="ltr">${esc(m.fr)}</div>` : ""}
          </div>
        `).join("")}
      </div>`;
      return;
    }

    if (activeTab === "library") {
      const comps = CATALOG.programComponents || [];
      const progs = (CATALOG.libraryPrograms || []).filter((p) => !q || norm(JSON.stringify(p)).includes(q));
      body.innerHTML = `
        <div class="mb-3">
          <div class="text-[11px] font-bold text-[#e5b869] mb-1.5">مكوّنات البرنامج الرسمي (library.takwin.dz)</div>
          <div class="flex flex-wrap gap-1.5">
            ${comps.map((c) => `<span class="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[10.5px] text-slate-200">${esc(typeof c === "string" ? c : c.name || c.ar || c.code)}</span>`).join("")}
          </div>
        </div>
        <div class="grid gap-2 md:grid-cols-2">
          ${progs.map((p) => `
            <div class="p-3 rounded-xl bg-white/[0.04] border border-white/10">
              <div class="text-[12px] font-extrabold text-[#f5d694]">${esc(p.title || p.name || p.code)}</div>
              <div class="text-[10px] text-slate-400 font-mono" dir="ltr">${esc(p.code || "")} ${p.level ? "· " + esc(p.level) : ""}</div>
              ${p.equipmentPlan ? `<div class="mt-1 text-[10.5px] text-emerald-300">🛠️ مخطط التجهيزات متاح (Plan d'équipement)</div>` : ""}
            </div>
          `).join("")}
        </div>`;
    }
  };

  window.openV104CatalogModal = async () => {
    const cat = await loadCatalog();
    let m = document.getElementById("v104-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v104-modal";
      m.className = "fixed inset-0 z-[9995] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4";
      m.onclick = (e) => { if (e.target.id === "v104-modal") m.classList.add("hidden"); };
      document.body.appendChild(m);
    }

    const meta = cat?.meta || {};
    const certs = Array.from(new Set((cat?.tiaretOffers || []).map((o) => o.c).filter(Boolean))).sort();
    const modes = Array.from(new Set((cat?.tiaretOffers || []).map((o) => o.m).filter(Boolean))).sort();
    const branches = (cat?.branches || []);

    m.innerHTML = `
      <div class="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-[#0c1322] border border-[#e5b869]/40 shadow-2xl overflow-hidden text-slate-100" dir="rtl">
        <div class="p-3 sm:p-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#060911]/90">
          <div>
            <div class="flex items-center gap-2">
              <span class="text-lg">🌐</span>
              <span class="font-black text-sm sm:text-base text-[#f5d694]">كتالوج RNFC وتكوين · عروض فيفري 2027</span>
              <span class="px-2 py-0.5 rounded-full bg-[#e5b869] text-[#060911] text-[10px] font-black font-mono">V105</span>
            </div>
            <div class="text-[10.5px] text-slate-400 mt-0.5">
              تيارت: <b class="text-emerald-300">${esc(meta.tiaretTotalOffers || 0)}</b> عرضاً (${esc(meta.tiaretInstitutions || 0)} مؤسسة · ${esc(meta.tiaretUniqueSpecialties || 0)} تخصصاً) | وطنياً: <b class="text-sky-300">${esc(meta.nationalTotalOffers || 0)}</b> عرضاً (${esc(meta.nationalSpecialties || 0)} تخصصاً · ${esc(meta.nationalBranches || 0)} شعبة)
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" onclick="v105ExportTiaretOffersCSV()" class="px-2.5 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[11px] font-bold">⬇ CSV تيارت</button>
            <button type="button" onclick="v104SyncCatalogToCloud()" class="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold">☁️ مزامنة للسحابة</button>
            <button type="button" onclick="document.getElementById('v104-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
          </div>
        </div>

        <div id="v104-sync-status" class="px-4 py-1 text-[11px] bg-white/[0.02] border-b border-white/5 empty:hidden"></div>

        <div class="px-3 sm:px-4 pt-2.5 pb-2 border-b border-white/10 space-y-2 bg-[#0a101d]">
          <div class="flex gap-1.5 overflow-x-auto pb-1">
            <button type="button" data-v104-tab="tiaret" onclick="v104SetTab('tiaret')">تيارت فيفري 2027 (${esc(meta.tiaretTotalOffers || 0)})</button>
            <button type="button" data-v104-tab="national" onclick="v104SetTab('national')">الوطني (${esc(meta.nationalSpecialties || 0)})</button>
            <button type="button" data-v104-tab="branches" onclick="v104SetTab('branches')">الشعب (${esc(meta.nationalBranches || 0)})</button>
            <button type="button" data-v104-tab="modes" onclick="v104SetTab('modes')">الأنماط (${esc((cat?.modes || []).length)})</button>
            <button type="button" data-v104-tab="library" onclick="v104SetTab('library')">البرامج والتجهيزات (${esc((cat?.libraryPrograms || []).length)})</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-1.5">
            <input id="v104-search" oninput="v105OnFilter()" value="${esc(searchQ)}" placeholder="ابحث بالتخصص أو الرمز أو المؤسسة..." class="sm:col-span-2 px-3 py-1.5 rounded-xl bg-black/40 border border-white/15 text-[11.5px] text-white outline-none focus:border-[#e5b869]" />
            <select id="v105-cert" onchange="v105OnFilter()" class="px-2 py-1.5 rounded-xl bg-black/40 border border-white/15 text-[11px] text-white">
              <option value="">كل الشهادات</option>
              ${certs.map((c) => `<option value="${esc(c)}" ${filterCert === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
            <select id="v105-branch" onchange="v105OnFilter()" class="px-2 py-1.5 rounded-xl bg-black/40 border border-white/15 text-[11px] text-white">
              <option value="">كل الشعب</option>
              ${branches.map((b) => `<option value="${esc(b.code)}" ${filterBranch === b.code ? "selected" : ""}>${esc(b.code)} — ${esc(b.ar)}</option>`).join("")}
            </select>
          </div>
          <div class="flex flex-wrap gap-1.5 items-center">
            <select id="v105-mode" onchange="v105OnFilter()" class="px-2 py-1 rounded-lg bg-black/40 border border-white/15 text-[10.5px] text-slate-200">
              <option value="">كل أنماط التكوين</option>
              ${modes.map((md) => `<option value="${esc(md)}" ${filterMode === md ? "selected" : ""}>${esc(md)}</option>`).join("")}
            </select>
            <span class="text-[10px] text-slate-400">المصدر: ملف عروض التكوين الرسمي (21-12-2026) + RNFC + تكوين</span>
          </div>
        </div>

        <div id="v104-body" class="flex-1 overflow-y-auto p-3 sm:p-4"></div>
      </div>`;

    m.classList.remove("hidden");
    window.v104SetTab(activeTab);
  };

  // Fuse directly into Gamma Sovereign Brain
  const hookBrain = () => {
    if (typeof window.v95SovereignAnswer !== "function" || window.__v104Fused) return;
    window.__v104Fused = true;
    const orig = window.v95SovereignAnswer;
    window.v95SovereignAnswer = function (rawQuestion) {
      const q = norm(rawQuestion);
      const isCatalogQ = /(عروض|عرض|تخصص|تخصصات|فيفري|دوره|مفتوح|rnfc|تكوين|شعبه|شعب|نمط|انماط|تجهيز|برنامج|مخطط|bts|cap|cmp|cqp|bt|cfps)/.test(q);
      if (isCatalogQ && CATALOG) {
        const meta = CATALOG.meta || {};
        const tiaret = CATALOG.tiaretOffers || [];
        const tokens = q.split(/\s+/).filter((t) => t.length >= 2 && !/^(ما|هي|في|من|عن|كم|كل|هل|التي|هذه|دوره|فيفري|2027|عروض|عرض|تخصص|تخصصات|مفتوح|مفتوحه|تيارت|المهني|التكوين|ولايه)$/.test(t));
        let matches = tiaret;
        if (tokens.length) {
          matches = tiaret.filter((o) => {
            const hay = norm(`${o.ic} ${o.in} ${o.sc} ${o.sa} ${o.sf} ${o.br} ${o.c} ${o.m} ${o.l}`);
            return tokens.every((t) => hay.includes(t));
          });
        }
        if (tokens.length && matches.length > 0 && matches.length <= 25) {
          const lines = matches.slice(0, 12).map((o) => `• ${o.sa} (${o.sc}) — ${o.c} | ${o.m} | ${o.in}`).join("\n");
          const more = matches.length > 12 ? `\n... و${matches.length - 12} عرضاً إضافياً داخل نافذة كتالوج V105.` : "";
          return `عروض ولاية تيارت لدورة فيفري 2027 المطابقة لسؤالك (${matches.length} عرضاً):\n${lines}${more}`;
        }
        if (/(وطني|الوطن|الجزائر|كم عرض|كم تخصص)/.test(q)) {
          return `بحسب ملف عروض التكوين الرسمي لدورة فيفري 2027:\n• وطنياً: ${meta.nationalTotalOffers} عرضاً مفتوحاً في ${meta.nationalWilayas} ولاية، تشمل ${meta.nationalSpecialties} تخصصاً عبر ${meta.nationalBranches} شعبة.\n• ولاية تيارت (14): ${meta.tiaretTotalOffers} عرضاً مفتوحاً في ${meta.tiaretInstitutions} مؤسسة (${meta.tiaretUniqueSpecialties} تخصصاً مختلفاً)، تبدأ بتاريخ 2027-02-14.`;
        }
        if (matches.length === tiaret.length || matches.length > 25) {
          return `لدينا في غاما (V110) القائمة الرسمية الكاملة لدورة فيفري 2027:\n• ولاية تيارت: ${meta.tiaretTotalOffers} عرضاً مفتوحاً في ${meta.tiaretInstitutions} مؤسسة (${meta.tiaretUniqueSpecialties} تخصصاً).\n• وطنياً: ${meta.nationalTotalOffers} عرضاً (${meta.nationalSpecialties} تخصصاً).\nافتح «🌐 كتالوج RNFC وتكوين (V110)» للبحث والفلترة وتصدير CSV أو المزامنة للسحابة.`;
        }
      }
      return orig.apply(this, arguments);
    };
  };

  /* V110: unified smart search lives in gamma-v95-sovereign-brain.js */
})();
