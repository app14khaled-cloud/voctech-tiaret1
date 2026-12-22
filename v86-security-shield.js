/* Gamma V86 — Security Shield, Runtime Contrast Auto-Guard & Executive Rules Center */
(() => {
  "use strict";

  const FIRESTORE_RULES_SNIPPET = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /voctech_app/{docId} {
      allow read, write: if request.auth != null && request.auth.token.email == 'app14khaled@gmail.com';
    }
    match /portal_submissions/{subId} {
      allow create: if request.resource.data.name is string
                    && request.resource.data.token is string
                    && request.resource.data.name.size() > 1;
      allow read, update, delete: if request.auth != null && request.auth.token.email == 'app14khaled@gmail.com';
    }
    match /gamma_knowledge_base/{docId} {
      allow read, write: if request.auth != null && request.auth.token.email == 'app14khaled@gmail.com';
    }
  }
}`;

  // Relative luminance helper for live contrast auto-guard
  function parseRgb(str) {
    const m = String(str || "").match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    const a = m[4] === undefined ? 1 : parseFloat(m[4]);
    return { r: +m[1], g: +m[2], b: +m[3], a };
  }
  function relLum({ r, g, b }) {
    const s = [r, g, b].map(v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
  }

  let fixedContrastCount = 0;

  // Enforce rel="noopener noreferrer" on all external _blank links
  function hardenExternalLinks(root = document) {
    let fixed = 0;
    root.querySelectorAll('a[target="_blank"]').forEach(a => {
      const rel = (a.getAttribute("rel") || "").toLowerCase();
      if (!rel.includes("noopener") || !rel.includes("noreferrer")) {
        a.setAttribute("rel", "noopener noreferrer");
        fixed++;
      }
    });
    return fixed;
  }

  // Runtime guard: repairs any dynamically created element where text & background collide
  function autoFixContrast(root = document.body) {
    if (!root) return 0;
    let count = 0;
    const targets = root.querySelectorAll("div,section,article,aside,card,button,span,p,td,th,label,a,h1,h2,h3,h4,li");
    const limit = Math.min(targets.length, 600);
    for (let i = 0; i < limit; i++) {
      const el = targets[i];
      if (el.closest("#v80-letter-sheet")) continue;
      if (!el.childNodes || !el.textContent || !el.textContent.trim()) continue;
      const cs = getComputedStyle(el);
      const bg = parseRgb(cs.backgroundColor);
      const fg = parseRgb(cs.color);
      if (!bg || !fg || bg.a < 0.75) continue;
      const lBg = relLum(bg);
      const lFg = relLum(fg);
      const ratio = (Math.max(lBg, lFg) + 0.05) / (Math.min(lBg, lFg) + 0.05);
      if (ratio < 3.0) {
        if (lBg > 0.55) {
          // Bright background accidentally holding light text → force deep obsidian ink
          el.style.setProperty("color", "#060911", "important");
        } else {
          // Dark background accidentally holding dark text → force crisp luminous ink
          el.style.setProperty("color", "#f8fafc", "important");
        }
        count++;
      }
    }
    fixedContrastCount += count;
    return count;
  }

  // Scan localStorage for accidentally pasted sensitive AI API keys
  function scanLocalKeyExposure() {
    const warnings = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || "";
        const v = String(localStorage.getItem(k) || "");
        if (/AIzaSy[0-9A-Za-z_-]{30,}/.test(v) || /sk-[A-Za-z0-9]{20,}/.test(v)) {
          warnings.push(k);
        }
      }
    } catch (_) {}
    return warnings;
  }

  function computeAudit() {
    const hasCSP = !!document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    const hasReferrer = !!document.querySelector('meta[name="referrer"]');
    const isHttps = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
    const instList = (typeof state !== "undefined" && Array.isArray(state.institutions)) ? state.institutions : [];
    const pof7aClean = !instList.some(i => String(i.code || i.id || "").toUpperCase().includes("POF7A"));
    const exposedLocalKeys = scanLocalKeyExposure();
    const fixedLinks = hardenExternalLinks();
    const ultra = document.documentElement.classList.contains("v86-ultra-contrast");

    let score = 50;
    if (hasCSP) score += 15;
    if (hasReferrer) score += 10;
    if (isHttps) score += 10;
    if (pof7aClean) score += 10;
    if (fixedLinks === 0) score += 5;

    return {
      score: Math.min(100, score),
      hasCSP,
      hasReferrer,
      isHttps,
      pof7aClean,
      instCount: instList.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A")).length || 35,
      exposedLocalKeys,
      fixedContrastCount,
      ultra
    };
  }

  window.v86ToggleUltraContrast = () => {
    const on = document.documentElement.classList.toggle("v86-ultra-contrast");
    try { localStorage.setItem("voctech_v86_ultra_contrast", on ? "1" : "0"); } catch (_) {}
    autoFixContrast();
    if (typeof window.openV86SecurityModal === "function" && !document.getElementById("v86-security-modal")?.classList.contains("hidden")) {
      window.openV86SecurityModal();
    }
  };

  window.v86CopyRules = async () => {
    const st = document.getElementById("v86-rules-msg");
    try {
      await navigator.clipboard.writeText(FIRESTORE_RULES_SNIPPET);
      if (st) st.textContent = "✅ تم نسخ قواعد Firestore الكاملة إلى الحافظة — الصقها في تبويب «القواعد» ثم اضغط «نشر».";
    } catch (_) {
      const ta = document.getElementById("v86-rules-ta");
      if (ta) { ta.select(); document.execCommand?.("copy"); }
      if (st) st.textContent = "✅ تم تحديد النص — انسخه يدوياً ثم الصقه في تبويب «القواعد».";
    }
  };

  window.v86RunContrastRepair = () => {
    const n = autoFixContrast();
    const st = document.getElementById("v86-rules-msg");
    if (st) st.textContent = n > 0
      ? `✅ تم إصلاح تباين ${n} عنصراً تلقائياً في الشاشة الحالية.`
      : "✅ جميع النصوص الظاهرة حالياً ذات تباين واضح وممتاز.";
  };

  window.openV86SecurityModal = () => {
    const a = computeAudit();
    let m = document.getElementById("v86-security-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v86-security-modal";
      m.className = "fixed inset-0 z-[10140] bg-[#04070d]/92 backdrop-blur-lg flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    const row = (ok, label, detail) => `
      <div class="flex items-center justify-between gap-2 rounded-xl bg-[#0c1322] border border-white/10 px-3 py-2">
        <div>
          <div class="text-xs font-bold text-white">${label}</div>
          <div class="text-[10.5px] text-slate-300">${detail}</div>
        </div>
        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${ok ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40" : "bg-amber-500/20 text-amber-200 border border-amber-400/40"}">${ok ? "مُفعّل ✓" : "تنبيه"}</span>
      </div>`;

    m.innerHTML = `
      <div class="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#060911] border border-[#e5b869]/45 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-gradient-to-l from-[#e5b869]/12 to-transparent">
          <div>
            <div class="text-base font-extrabold text-[#f5d694]">🛡️ درع الأمان والتباين الإبداعي (V86)</div>
            <div class="text-[10.5px] text-slate-300">حماية شاملة · إصلاح تلقائي للنصوص البيضاء · قواعد Firestore الجاهزة</div>
          </div>
          <button type="button" onclick="document.getElementById('v86-security-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>
        <div class="p-4 space-y-3 text-xs text-slate-100">
          <div class="rounded-2xl bg-[#0c1322] border border-[#e5b869]/35 p-3 flex items-center justify-between gap-3">
            <div>
              <div class="text-[11px] text-slate-300">مؤشر الحماية الحيّ لنظام غاما</div>
              <div class="text-2xl font-extrabold text-[#f5d694]">${a.score}%</div>
            </div>
            <div class="flex flex-wrap gap-2 justify-end">
              <button type="button" onclick="v86ToggleUltraContrast()" class="px-3 py-1.5 rounded-xl bg-[#e5b869] text-[#060911] font-extrabold text-[11px]">${a.ultra ? "✓ التباين الفائق مُفعّل" : "✨ تفعيل التباين الفائق"}</button>
              <button type="button" onclick="v86RunContrastRepair()" class="px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/45 text-sky-100 font-bold text-[11px]">👁️ فحص وإصلاح الخطوط</button>
            </div>
          </div>

          <div class="grid sm:grid-cols-2 gap-2">
            ${row(a.hasCSP, "سياسة أمان المحتوى (CSP)", "تمنع حقن السكربتات الضارة والمصادر المجهولة")}
            ${row(a.hasReferrer, "حماية المُحيل (Referrer-Policy)", "تمنع تسريب روابط البوابات الخارجية")}
            ${row(a.isHttps, "بروتوكول الاتصال الآمن (HTTPS)", location.protocol === "https:" ? "اتصال مشفّر بالكامل" : "بيئة محلية للتجربة")}
            ${row(a.pof7aClean, "عزل المؤسسات الحقيقية", `${a.instCount} مؤسسة معتمدة (تم استبعاد POF7A نهائياً)`)}
          </div>

          <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3 space-y-2">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="font-extrabold text-[#f5d694]">🔐 قواعد Firestore الكاملة (جاهزة للنسخ)</span>
              <button type="button" onclick="v86CopyRules()" class="px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-100 font-bold text-[11px]">📋 نسخ القواعد</button>
            </div>
            <textarea id="v86-rules-ta" readonly dir="ltr" rows="10" class="w-full rounded-xl bg-[#060911] border border-white/10 p-2.5 font-mono text-[10.5px] text-emerald-200">${FIRESTORE_RULES_SNIPPET}</textarea>
          </div>

          <div id="v86-rules-msg" class="text-[11px] text-amber-200 font-semibold"></div>
          ${a.exposedLocalKeys.length ? `<div class="rounded-xl bg-amber-500/15 border border-amber-400/40 p-2.5 text-[10.5px] text-amber-100">⚠️ يوجد مفتاح محفوظ محلياً داخل المتصفح فقط (${a.exposedLocalKeys.join(", ")}) — لا تتم مشاركته مع GitHub أو أي جهة خارجية.</div>` : ""}
        </div>
      </div>
    `;
    m.classList.remove("hidden");
  };

  function injectFab() {
    if (document.getElementById("v86-fab-shield")) return;
    // Do not show admin shield pill on isolated institution portals (?portal=...)
    if (new URLSearchParams(location.search).has("portal")) return;
    const btn = document.createElement("button");
    btn.id = "v86-fab-shield";
    btn.type = "button";
    btn.innerHTML = `<span>🛡️</span><span>درع الأمان · V130</span>`;
    btn.onclick = window.openV86SecurityModal;
    document.body.appendChild(btn);
  }

  function init() {
    try {
      if (localStorage.getItem("voctech_v86_ultra_contrast") === "1") {
        document.documentElement.classList.add("v86-ultra-contrast");
      }
    } catch (_) {}
    hardenExternalLinks();
    autoFixContrast();
    injectFab();

    // Hook into V73 radial brain modal
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v86BrainHooked) {
      window.__v86BrainHooked = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v86) {
          strip.dataset.v86 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('shield','openV86SecurityModal')" class="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-[#e5b869]/60 text-[10.5px] text-[#f5d694] font-extrabold">🛡️ درع الأمان والتباين (V86)</button>`);
        }
      };
    }

    // Watch DOM for newly opened modals/tables and keep contrast + external links hardened
    let timer = null;
    const mo = new MutationObserver(() => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        hardenExternalLinks();
        autoFixContrast();
      }, 280);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(init, 250));
  } else {
    setTimeout(init, 250);
  }
})();
