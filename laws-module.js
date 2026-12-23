/* ============================================================
 * OMEGA LEGAL MIND V1 — Hardened for Tiaret OS V151
 * Zero innerHTML · Zero alert() · Zero inline onclick
 * ============================================================ */
(function () {
  "use strict";

  const ART_KEY = "tiaret_os_v151_legal_articles";
  const FAV_KEY = "tiaret_os_v151_legal_favs";

  function loadJson(k, fb) {
    try { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : fb; }
    catch (_) { return fb; }
  }
  function saveJson(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {}
  }

  function h(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  const STATE = {
    laws: [],
    articles: loadJson(ART_KEY, {}),
    favorites: loadJson(FAV_KEY, []),
    loaded: false
  };

  const SUGGEST_RULES = [
    { match: /ترقية|ترقيات|رتبة|ترقين/, lawId: "jo_2009_013", reason: "القانون الأساسي للأسلاك" },
    { match: /توظيف|توظيفات|منصب|مسابقة|إدماج/, lawId: "jo_2009_013", reason: "تنظيم الأسلاك والتوظيف" },
    { match: /نقل|تنقل|تحويل/, lawId: "jo_2009_013", reason: "مسارات الموظفين" },
    { match: /فتح مؤسسة|اعتماد موقع|تصنيف مؤسسة/, lawId: "jo_2016_075", reason: "تنظيم المؤسسات" },
    { match: /مؤسسة خاصة|اعتماد|ترخيص خاص/, lawId: "jo_2018_036", reason: "المؤسسات الخاصة" },
    { match: /تكوين أولي|دورة|عرض|فيفري|سبتمبر/, lawId: "jo_2016_067", reason: "نظام التكوين الأولي" },
    { match: /شهادة|شهادات|تتويج|امتحان|تخرج/, lawId: "jo_2016_067", reason: "الشهادات المتوجة" },
    { match: /تكوين متواصل|رسكلة|متواصل/, lawId: "jo_2024_010", reason: "التكوين المتواصل" }
  ];

  function searchLaws(query, cat, onlyFav) {
    const q = String(query || "").toLowerCase().trim();
    return STATE.laws.filter((law) => {
      if (cat && law.category !== cat) return false;
      if (onlyFav && !STATE.favorites.includes(law.id)) return false;
      if (!q) return true;
      const hay = [
        law.ref, law.title, law.summary, law.category, law.sector,
        ...(law.tags || []),
        ...(law.applies_to || []),
        ...(law.key_articles || []).map((a) => `${a.num} ${a.text}`),
        ...(STATE.articles[law.id] || []).map((a) => `${a.num} ${a.text}`)
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  function suggestLaws(text) {
    const t = String(text || "");
    const out = [];
    const seen = new Set();
    for (const rule of SUGGEST_RULES) {
      if (rule.match.test(t) && !seen.has(rule.lawId)) {
        const law = STATE.laws.find((l) => l.id === rule.lawId);
        if (law) { out.push({ law, reason: rule.reason }); seen.add(law.id); }
      }
    }
    return out;
  }

  function buildCitation(law, articleNum) {
    const parts = [law.title];
    if (articleNum) parts.push(articleNum);
    parts.push(`(${law.url})`);
    return parts.join(" — ");
  }

  function isSafeHttpsUrl(u) {
    try {
      const parsed = new URL(String(u || ""));
      return parsed.protocol === "https:";
    } catch (_) { return false; }
  }

  function copyText(txt, btn, origLabel) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(txt).then(() => {
      if (btn) {
        btn.textContent = "✓ نُسخ";
        setTimeout(() => { btn.textContent = origLabel; }, 1400);
      }
    }).catch(() => {});
  }

  function fillA4FromLaw(law) {
    const subj = document.getElementById("a4-subj-txt");
    const body = document.getElementById("a4-body-txt");
    const dt = new Date().toISOString().slice(0, 10);
    if (subj) subj.textContent = `الموضوع: مراسلة استناداً إلى ${law.ref}`;
    if (body) body.textContent = `استناداً إلى ${law.title}\nالمرجع: الجريدة الرسمية رقم ${law.jo_no} لسنة ${law.year}\nالرابط الرسمي: ${law.url}\n\n(اكتب موضوع المراسلة والتفاصيل المطلوبة هنا.)`;
    const dtEl = document.getElementById("a4-date-txt");
    if (dtEl) dtEl.textContent = `التاريخ: ${dt}`;
    const target = document.getElementById("a4-preview");
    if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function renderLibrary() {
    const container = document.getElementById("lm-list");
    const status = document.getElementById("lm-status");
    if (!container) return;

    const q = (document.getElementById("lm-search") || {}).value || "";
    const cat = (document.getElementById("lm-cat") || {}).value || "";
    const onlyFav = Boolean((document.getElementById("lm-fav-only") || {}).checked);
    const list = searchLaws(q, cat, onlyFav);

    if (status) {
      status.textContent = `المعروض: ${list.length} من أصل ${STATE.laws.length} قانون · المفضلة: ${STATE.favorites.length}`;
      status.className = list.length ? "out good" : "out warn";
    }

    container.textContent = "";
    if (!list.length) {
      container.appendChild(h("div", "out warn", "لا نتائج مطابقة لبحثك."));
      return;
    }

    list.forEach((law) => {
      const isFav = STATE.favorites.includes(law.id);
      const extra = Array.isArray(STATE.articles[law.id]) ? STATE.articles[law.id] : [];
      const allArts = [...(law.key_articles || []), ...extra];

      const card = h("div", "", "");
      card.style.cssText = "padding:12px;border-radius:12px;border:1px solid rgba(212,175,55,0.22);background:rgba(255,255,255,0.03);display:grid;gap:8px";

      const head = h("div", "", "");
      head.style.cssText = "display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap";
      head.appendChild(h("strong", "", `⚖️ ${law.title}`));
      head.appendChild(h("span", "card-tag", `${law.ref} · JO ${law.jo_no}/${law.year}`));
      card.appendChild(head);

      const sum = h("div", "", law.summary || "—");
      sum.style.cssText = "font-size:12.5px;opacity:0.88;line-height:1.7";
      card.appendChild(sum);

      if (allArts.length) {
        const det = document.createElement("details");
        det.appendChild(h("summary", "", `📖 المواد المحفوظة (${allArts.length})`));
        const artWrap = h("div", "", "");
        artWrap.style.cssText = "display:grid;gap:6px;margin-top:6px";
        allArts.forEach((a) => {
          const box = h("div", "", "");
          box.style.cssText = "padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(0,0,0,0.2)";
          const numEl = h("strong", "", a.num);
          numEl.style.cssText = "font-size:12px;color:#f0d27a;display:block";
          const txtEl = h("div", "", a.text);
          txtEl.style.cssText = "font-size:12px;opacity:0.88;margin-top:2px";
          box.appendChild(numEl);
          box.appendChild(txtEl);
          artWrap.appendChild(box);
        });
        det.appendChild(artWrap);
        card.appendChild(det);
      }

      // Add manual article row
      const addRow = h("div", "", "");
      addRow.style.cssText = "display:grid;grid-template-columns:110px 1fr auto;gap:6px";
      const inNum = h("input", "", "");
      inNum.placeholder = "المادة X";
      inNum.style.cssText = "padding:6px 8px;font-size:12px";
      const inTxt = h("input", "", "");
      inTxt.placeholder = "نص المادة أو ملخصها...";
      inTxt.style.cssText = "padding:6px 8px;font-size:12px";
      const bAdd = h("button", "alt sm", "+ حفظ مادة");
      bAdd.type = "button";
      bAdd.addEventListener("click", () => {
        const num = inNum.value.trim();
        const txt = inTxt.value.trim();
        if (!num || !txt) return;
        if (!Array.isArray(STATE.articles[law.id])) STATE.articles[law.id] = [];
        STATE.articles[law.id].push({ num, text: txt, topics: [] });
        saveJson(ART_KEY, STATE.articles);
        renderLibrary();
      });
      addRow.appendChild(inNum);
      addRow.appendChild(inTxt);
      addRow.appendChild(bAdd);
      card.appendChild(addRow);

      // Action row
      const acts = h("div", "", "");
      acts.style.cssText = "display:flex;gap:6px;flex-wrap:wrap";
      if (isSafeHttpsUrl(law.url)) {
        const aPdf = h("a", "btn sm", "📄 فتح PDF الرسمي");
        aPdf.href = law.url;
        aPdf.target = "_blank";
        aPdf.rel = "noopener noreferrer";
        aPdf.style.cssText = "text-decoration:none;display:inline-flex;align-items:center";
        acts.appendChild(aPdf);
      }
      const bCite = h("button", "alt sm", "📋 نسخ الإشارة");
      bCite.type = "button";
      bCite.addEventListener("click", () => copyText(buildCitation(law), bCite, "📋 نسخ الإشارة"));

      const bLetter = h("button", "sm", "✍️ إنشاء مراسلة");
      bLetter.type = "button";
      bLetter.addEventListener("click", () => fillA4FromLaw(law));

      const bFav = h("button", "dark sm", isFav ? "⭐ مفضلة" : "☆ للمفضلة");
      bFav.type = "button";
      bFav.addEventListener("click", () => {
        const idx = STATE.favorites.indexOf(law.id);
        if (idx >= 0) STATE.favorites.splice(idx, 1);
        else STATE.favorites.push(law.id);
        saveJson(FAV_KEY, STATE.favorites);
        renderLibrary();
      });

      acts.appendChild(bCite);
      acts.appendChild(bLetter);
      acts.appendChild(bFav);
      card.appendChild(acts);
      container.appendChild(card);
    });
  }

  function injectPanel() {
    const lawsView = document.getElementById("view-laws");
    if (!lawsView || document.getElementById("lm-panel")) return;
    const grid = lawsView.querySelector("main") || lawsView;

    const card = h("div", "card col-12", "");
    card.id = "lm-panel";

    const head = h("div", "card-head", "");
    head.appendChild(h("h3", "", "🧠 الضمير القانوني (OMEGA LEGAL MIND)"));
    head.appendChild(h("span", "card-tag", "SMART CITATIONS"));
    card.appendChild(head);

    const row = h("div", "", "");
    row.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:10px;align-items:end";

    const wQ = h("div", "", "");
    wQ.appendChild(h("label", "", "بحث برقم القانون أو الموضوع"));
    const inQ = h("input", "", "");
    inQ.id = "lm-search";
    inQ.type = "search";
    inQ.placeholder = "مثال: ترقية، 09-93، تكوين متواصل...";
    wQ.appendChild(inQ);

    const wCat = h("div", "", "");
    wCat.appendChild(h("label", "", "التصنيف"));
    const selCat = h("select", "", "");
    selCat.id = "lm-cat";
    ["", "قانون أساسي", "تنظيم", "تكوين", "شهادات", "متواصل"].forEach((c) => {
      const o = h("option", "", c || "كل التصنيفات");
      o.value = c;
      selCat.appendChild(o);
    });
    wCat.appendChild(selCat);

    const wFav = h("label", "", "");
    wFav.style.cssText = "display:flex;align-items:center;gap:6px;height:42px;cursor:pointer;font-size:13px";
    const cbFav = h("input", "", "");
    cbFav.id = "lm-fav-only";
    cbFav.type = "checkbox";
    wFav.appendChild(cbFav);
    wFav.appendChild(h("span", "", "المفضلة فقط"));

    const bClear = h("button", "alt sm", "إظهار الكل");
    bClear.type = "button";
    bClear.style.height = "42px";

    row.appendChild(wQ);
    row.appendChild(wCat);
    row.appendChild(wFav);
    row.appendChild(bClear);
    card.appendChild(row);

    const status = h("div", "out", "جاري تحميل laws-library.json...");
    status.id = "lm-status";
    status.style.marginBottom = "10px";
    card.appendChild(status);

    const list = h("div", "", "");
    list.id = "lm-list";
    list.style.cssText = "display:grid;gap:10px";
    card.appendChild(list);

    grid.appendChild(card);

    inQ.addEventListener("input", renderLibrary);
    selCat.addEventListener("change", renderLibrary);
    cbFav.addEventListener("change", renderLibrary);
    bClear.addEventListener("click", () => {
      inQ.value = ""; selCat.value = ""; cbFav.checked = false; renderLibrary();
    });
  }

  function watchA4Suggestions() {
    const a4Body = document.getElementById("a4-body-txt");
    if (!a4Body) return;
    const renderSugg = () => {
      let box = document.getElementById("a4-legal-suggest");
      if (!box) {
        box = h("div", "out", "");
        box.id = "a4-legal-suggest";
        box.style.marginTop = "10px";
        a4Body.parentElement.appendChild(box);
      }
      const suggs = suggestLaws(`${(document.getElementById("a4-subj-txt") || {}).textContent || ""} ${a4Body.textContent || ""}`);
      box.textContent = "";
      if (!suggs.length) {
        box.className = "out";
        box.textContent = "⚖️ اكتب في المراسلة (مثل: ترقية، توظيف، تكوين متواصل، شهادة، مؤسسة خاصة) لتظهر اقتراحات قانونية تلقائية.";
        return;
      }
      box.className = "out good";
      box.appendChild(h("strong", "", "⚖️ اقتراحات قانونية تلقائية لمراسلتك:"));
      suggs.forEach(({ law, reason }) => {
        const line = h("div", "", "");
        line.style.cssText = "display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap";
        line.appendChild(h("span", "", `${law.ref} — ${law.title} (${reason})`));
        const b = h("button", "alt sm", "📋 استشهد");
        b.type = "button";
        b.addEventListener("click", () => copyText(buildCitation(law), b, "📋 استشهد"));
        line.appendChild(b);
        box.appendChild(line);
      });
    };

    const obs = new MutationObserver(renderSugg);
    obs.observe(a4Body, { childList: true, subtree: true, characterData: true });
    renderSugg();
  }

  async function loadLibrary() {
    try {
      const res = await fetch("./laws-library.json");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      STATE.laws = Array.isArray(data.laws) ? data.laws : [];
      STATE.loaded = true;
      renderLibrary();
      watchA4Suggestions();
    } catch (err) {
      const st = document.getElementById("lm-status");
      if (st) {
        st.className = "out warn";
        st.textContent = "تعذّر تحميل laws-library.json (شغّل التطبيق عبر GitHub Pages أو خادم HTTP).";
      }
    }
  }

  window.LegalMind = {
    suggest: suggestLaws,
    buildCitation,
    search: searchLaws,
    list: () => STATE.laws,
    addArticle: (lawId, num, text) => {
      if (!num || !text) return;
      if (!Array.isArray(STATE.articles[lawId])) STATE.articles[lawId] = [];
      STATE.articles[lawId].push({ num, text, topics: [] });
      saveJson(ART_KEY, STATE.articles);
      renderLibrary();
    }
  };

  function boot() {
    injectPanel();
    loadLibrary();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 150));
  } else {
    setTimeout(boot, 150);
  }
})();
