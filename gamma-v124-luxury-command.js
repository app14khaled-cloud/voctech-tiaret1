/* Gamma V124 — Executive Command Palette (لوحة الأوامر السريعة Ctrl+K / ⌘K)
 * Inspired by Linear / Raycast / Notion — adapted for Tiaret Vocational Training OS.
 * Strictly hidden while #login-screen is visible. Respects instScope / isPortal privacy guards.
 */
(() => {
  "use strict";
  if (window.__v124CommandLoaded) return;
  window.__v124CommandLoaded = true;

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const normAr = (s) =>
    String(s ?? "")
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[إأآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .toLowerCase()
      .trim();

  const isLocked = () => document.documentElement.dataset.v121Lock === "1";
  const isRestricted = () =>
    (typeof isPortal === "function" && isPortal()) ||
    (typeof currentUser !== "undefined" && currentUser && currentUser.instScope);

  function cleanInstName(raw, code) {
    return String(raw || code || "")
      .replace(/\|\s*[^|]+_تيارت\s*$/g, "")
      .replace(/تيارت_تيارت/g, "تيارت")
      .replace(/^مركز التكوين المهني\s*و\s*التمهين\s*/g, "مركز ")
      .replace(/^المعهد الوطني المتخصص في التكوين المهني\s*/g, "معهد ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function buildIndex() {
    const items = [];
    const restricted = isRestricted();

    // Quick Modules
    const actions = [
      { g: "إجراءات سريعة", t: "🎙️ فتح استوديو غاما الصوتي", s: "رجل / امرأة · 6 شخصيات", run: () => window.v116VoiceStudio && window.v116VoiceStudio.open() },
      { g: "إجراءات سريعة", t: "✉️ استوديو المراسلات الرسمية (4 نماذج)", s: "A4 / Word", run: () => typeof window.openV80CreativeSuiteModal === "function" && window.openV80CreativeSuiteModal() },
      { g: "إجراءات سريعة", t: "🏛️ المرصد — غرفة القيادة", s: "مؤشرات ولاية تيارت", run: () => typeof window.v98OpenObservatory === "function" && window.v98OpenObservatory() },
      { g: "إجراءات سريعة", t: "🛡️ درع الأمان والتباين", s: "الحماية والفحص", run: () => typeof window.openV86SecurityModal === "function" && window.openV86SecurityModal() },
    ];
    if (!restricted) {
      actions.push(
        { g: "إجراءات سريعة", t: "🧠 ذاكرة القطاع (إنذار مبكر)", s: "المتراجعة والمزمنة", run: () => { if (typeof window.switchTab === "function") window.switchTab("dashboard"); setTimeout(() => document.getElementById("v106-mem")?.scrollIntoView({ behavior: "smooth" }), 200); } },
        { g: "إجراءات سريعة", t: "🚀 الطيار الآلي (خطة الأسبوع)", s: "محاكي الأثر + الأولوية", run: () => { if (typeof window.switchTab === "function") window.switchTab("dashboard"); setTimeout(() => document.getElementById("v102-plan")?.scrollIntoView({ behavior: "smooth" }), 200); } },
        { g: "إجراءات سريعة", t: "✦ فحص NEXUS والنسخ الاحتياطي JSON", s: "للقراءة فقط", run: () => document.getElementById("nexus-core-launch")?.click() }
      );
    }
    items.push(...actions);

    // 4 Correspondence templates
    [
      ["استفسار إداري", "قالب رسمي جاهز"],
      ["إشعار بعجز بيداغوجي", "قالب رسمي جاهز"],
      ["مراسلة رسمية عامة", "قالب رسمي جاهز"],
      ["محضر اجتماع وتكليف", "قالب رسمي جاهز"],
    ].forEach(([name, meta]) => {
      items.push({
        g: "نماذج المراسلات (4)",
        t: `📄 ${name}`,
        s: meta,
        run: () => typeof window.openV80CreativeSuiteModal === "function" && window.openV80CreativeSuiteModal(),
      });
    });

    // Real Tiaret institutions & Feb 2027 offer counts
    const cat = window.__v104Catalog;
    if (cat && Array.isArray(cat.tiaretOffers)) {
      const grp = new Map();
      for (const o of cat.tiaretOffers) {
        if (!o.ic || String(o.ic).toUpperCase().includes("POF7A")) continue;
        if (!grp.has(o.ic)) grp.set(o.ic, { name: cleanInstName(o.in, o.ic), count: 0 });
        grp.get(o.ic).count++;
      }
      Array.from(grp.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .forEach(([ic, info]) => {
          items.push({
            g: "مؤسسات تيارت — فيفري 2027",
            t: `🏫 ${info.name}`,
            s: `${ic} · ${info.count} عروض`,
            run: () => {
              if (window.v116VoiceStudio) {
                window.v116VoiceStudio.open();
                window.v116VoiceStudio.ask(info.name);
              }
            },
          });
        });
    }

    return items;
  }

  let activeIdx = 0;
  let filtered = [];

  function renderList(qRaw) {
    const list = document.getElementById("v124-cmd-list");
    if (!list) return;
    const all = buildIndex();
    const q = normAr(qRaw);
    filtered = q
      ? all.filter((x) => normAr(`${x.g} ${x.t} ${x.s}`).includes(q)).slice(0, 28)
      : all.slice(0, 22);
    if (activeIdx >= filtered.length) activeIdx = 0;

    if (!filtered.length) {
      list.innerHTML = `<div style="padding:26px;text-align:center;color:#94a3b8;font-size:12.5px">لا توجد نتائج مطابقة لـ «${esc(qRaw)}»</div>`;
      return;
    }

    let html = "";
    let lastG = "";
    filtered.forEach((x, idx) => {
      if (x.g !== lastG) {
        lastG = x.g;
        html += `<div class="v124-grp">${esc(x.g)}</div>`;
      }
      html += `<button type="button" class="v124-item ${idx === activeIdx ? "act" : ""}" data-idx="${idx}"><span>${esc(x.t)}</span><small>${esc(x.s)}</small></button>`;
    });
    list.innerHTML = html;
    list.querySelectorAll(".v124-item").forEach((btn) => {
      btn.onclick = () => runItem(parseInt(btn.getAttribute("data-idx"), 10));
    });
  }

  function runItem(idx) {
    const item = filtered[idx];
    if (!item) return;
    closePalette();
    try { item.run(); } catch (e) { console.warn("[v124]", e); }
  }

  function openPalette() {
    if (isLocked()) return;
    const m = document.getElementById("v124-cmd-modal");
    const inp = document.getElementById("v124-cmd-input");
    if (!m || !inp) return;
    activeIdx = 0;
    inp.value = "";
    renderList("");
    m.classList.add("open");
    setTimeout(() => inp.focus(), 40);
  }

  function closePalette() {
    document.getElementById("v124-cmd-modal")?.classList.remove("open");
  }

  function mount() {
    if (document.getElementById("v124-cmd-fab")) return;
    const fab = document.createElement("button");
    fab.id = "v124-cmd-fab";
    fab.type = "button";
    fab.innerHTML = `<span>⚡ بحث سريع</span><kbd>⌘K</kbd>`;
    fab.onclick = openPalette;
    document.body.appendChild(fab);

    const modal = document.createElement("div");
    modal.id = "v124-cmd-modal";
    modal.innerHTML = `
      <div id="v124-cmd-box">
        <div class="v124-cmd-head">
          <span style="color:#e5b869;font-size:16px">⌕</span>
          <input id="v124-cmd-input" type="text" placeholder="ابحث عن مؤسسة، نموذج مراسلة، أو أداة (مثال: حمداني، واد ليلي، مراسلة)..." />
          <button type="button" id="v124-cmd-esc" style="background:#1e293b;color:#cbd5e1;border:1px solid rgba(255,255,255,.1);border-radius:7px;padding:3px 8px;font-size:10.5px;cursor:pointer">ESC</button>
        </div>
        <div id="v124-cmd-list"></div>
        <div class="v124-foot">
          <span>↑↓ للتنقّل · Enter للتنفيذ · ESC للإغلاق</span>
          <span>OBSIDIAN COMMAND · V124</span>
        </div>
      </div>`;
    document.body.appendChild(modal);

    modal.onclick = (e) => { if (e.target === modal) closePalette(); };
    modal.querySelector("#v124-cmd-esc").onclick = closePalette;
    const inp = modal.querySelector("#v124-cmd-input");
    inp.oninput = () => { activeIdx = 0; renderList(inp.value); };
    inp.onkeydown = (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); activeIdx = Math.min(filtered.length - 1, activeIdx + 1); renderList(inp.value); }
      else if (e.key === "ArrowUp") { e.preventDefault(); activeIdx = Math.max(0, activeIdx - 1); renderList(inp.value); }
      else if (e.key === "Enter") { e.preventDefault(); runItem(activeIdx); }
      else if (e.key === "Escape") { closePalette(); }
    };

    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (modal.classList.contains("open")) closePalette();
        else openPalette();
      } else if (e.key === "Escape" && modal.classList.contains("open")) {
        closePalette();
      }
    });
  }

  window.v124CommandPalette = Object.freeze({ open: openPalette, close: closePalette });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
})();
