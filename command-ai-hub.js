/* VOCTECH TIARET OS V171 — System Diagnostics, Backup/Restore & Cache Refresh Hub */
(function () {
  "use strict";

  const BACKUP_VERSION = "V171";
  const PREFIX = "tiaret_os_";
  const $ = (id) => document.getElementById(id);

  function bytesToKB(b) { return (b / 1024).toFixed(1) + " KB"; }

  function calcLocalStorageBytes() {
    let total = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || "";
        const v = localStorage.getItem(k) || "";
        total += (k.length + v.length) * 2;
      }
    } catch {}
    return total;
  }

  function gatherDiagnostics() {
    const offers = (window.__v104Catalog && window.__v104Catalog.tiaretOffers) || [];
    const ns = (window.__v104Catalog && window.__v104Catalog.nationalSpecialties) || [];
    const insts = window.INSTS || window.__v104Insts || [];
    let archCount = 0;
    try { archCount = JSON.parse(localStorage.getItem("tiaret_os_v170_correspondence_archive") || "[]").length; } catch {}
    return {
      version: BACKUP_VERSION,
      online: navigator.onLine,
      swSupported: "serviceWorker" in navigator,
      localStorageKB: bytesToKB(calcLocalStorageBytes()),
      localKeys: localStorage.length,
      offersCount: offers.length,
      takwinCodesCount: ns.length,
      instsCount: insts.length,
      correspondenceArchiveCount: archCount,
      ragReady: typeof window.OmegaVectorRAG === "object" || typeof window.omegaVectorRAG === "object",
      guardReady: typeof window.OmegaGuard === "object" || typeof window.omegaGuard === "object"
    };
  }

  function exportBackup() {
    const dump = {
      app: "VOCTECH TIARET OS",
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      data: {}
    };
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith(PREFIX) || k.startsWith("tiaret_") || k.startsWith("omega_"))) {
          dump.data[k] = localStorage.getItem(k);
        }
      }
    } catch {}
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "tiaret_os_backup_" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
    setStatus("✅ تم تنزيل النسخة الاحتياطية بنجاح (" + Object.keys(dump.data).length + " مفتاح).");
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (!parsed || typeof parsed.data !== "object") {
          setStatus("⚠️ ملف النسخة الاحتياطية غير صالح.");
          return;
        }
        let n = 0;
        Object.entries(parsed.data).forEach(([k, v]) => {
          if (typeof v === "string") { localStorage.setItem(k, v); n++; }
        });
        setStatus("✅ تم استعادة " + n + " عنصر بنجاح — أعد تحميل الصفحة لتطبيق الكل.");
        renderDiag();
      } catch {
        setStatus("⚠️ تعذّرت قراءة ملف JSON.");
      }
    };
    reader.readAsText(file, "utf-8");
  }

  async function refreshSwCache() {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
      setStatus("✅ تم مسح ذاكرة التخزين المؤقت القديمة وتحديث التطبيق — سيُعاد التحميل.");
      setTimeout(() => location.reload(), 700);
    } catch {
      setStatus("⚠️ تعذّر تحديث ذاكرة التخزين المؤقت تلقائياً.");
    }
  }

  function setStatus(msg) {
    const el = $("v171-hub-status");
    if (el) el.textContent = msg;
  }

  function renderDiag() {
    const el = $("v171-diag-grid");
    if (!el) return;
    const d = gatherDiagnostics();
    const cells = [
      ["الإصدار النشط", d.version],
      ["حالة الاتصال", d.online ? "متصل" : "غير متصل (Offline)"],
      ["عروض تيارت", d.offersCount || "—"],
      ["تخصصات تكوين النظيفة", d.takwinCodesCount || "—"],
      ["مؤسسات مسجّلة", d.instsCount || "—"],
      ["سجل المراسلات", d.correspondenceArchiveCount],
      ["ذاكرة المتصفح", d.localStorageKB + " (" + d.localKeys + " مفتاح)"],
      ["Service Worker", d.swSupported ? "مدعوم" : "غير مدعوم"]
    ];
    el.innerHTML = cells.map(([k, v]) =>
      `<div style="padding:8px 10px;border-radius:8px;background:rgba(30,41,59,.65);border:1px solid rgba(148,163,184,.2);">
        <div style="font-size:.72rem;opacity:.75;">${k}</div>
        <div style="font-size:.9rem;font-weight:700;margin-top:2px;">${v}</div>
      </div>`
    ).join("");
  }

  function buildModal() {
    if ($("v171-hub-modal")) return;
    const fab = document.createElement("button");
    fab.id = "v171-hub-fab";
    fab.type = "button";
    fab.title = "لوحة التشخيص والنسخ الاحتياطي (Alt+S)";
    fab.textContent = "⚙";
    fab.style.cssText = "position:fixed;bottom:16px;left:16px;z-index:9990;width:44px;height:44px;border-radius:50%;border:1px solid rgba(56,189,248,.6);background:#0f172a;color:#e2e8f0;font-size:1.15rem;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.45);";
    document.body.appendChild(fab);

    const modal = document.createElement("div");
    modal.id = "v171-hub-modal";
    modal.style.cssText = "display:none;position:fixed;inset:0;z-index:9995;background:rgba(2,6,23,.78);align-items:center;justify-content:center;padding:12px;";
    modal.innerHTML = `
      <div style="width:min(560px,95vw);max-height:90dvh;overflow-y:auto;background:#0f172a;color:#e2e8f0;border:1px solid rgba(56,189,248,.4);border-radius:14px;padding:16px;direction:rtl;font-family:inherit;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:1rem;">لوحة التشخيص والنسخ الاحتياطي — V171</h3>
          <button type="button" id="v171-hub-close" style="background:transparent;border:1px solid rgba(148,163,184,.4);color:#e2e8f0;border-radius:8px;padding:4px 10px;cursor:pointer;">إغلاق</button>
        </div>
        <div id="v171-diag-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:12px;"></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <button type="button" id="v171-backup-btn" style="padding:8px 12px;border-radius:8px;border:1px solid #38bdf8;background:rgba(56,189,248,.16);color:#e2e8f0;cursor:pointer;">⬇ تنزيل نسخة احتياطية JSON</button>
          <label style="padding:8px 12px;border-radius:8px;border:1px solid #34d399;background:rgba(52,211,153,.14);color:#e2e8f0;cursor:pointer;font-size:.86rem;">
            ⬆ استعادة نسخة احتياطية
            <input type="file" id="v171-restore-input" accept=".json" style="display:none;" />
          </label>
          <button type="button" id="v171-refresh-sw" style="padding:8px 12px;border-radius:8px;border:1px solid #fbbf24;background:rgba(251,191,36,.14);color:#e2e8f0;cursor:pointer;">🔄 تحديث ذاكرة التطبيق</button>
        </div>
        <div id="v171-hub-status" style="font-size:.8rem;opacity:.85;min-height:18px;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const open = () => { renderDiag(); modal.style.display = "flex"; };
    const close = () => { modal.style.display = "none"; };
    fab.addEventListener("click", open);
    $("v171-hub-close").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    $("v171-backup-btn").addEventListener("click", exportBackup);
    $("v171-restore-input").addEventListener("change", (e) => importBackup(e.target.files && e.target.files[0]));
    $("v171-refresh-sw").addEventListener("click", refreshSwCache);

    document.addEventListener("keydown", (e) => {
      if (e.altKey && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        if (modal.style.display === "flex") close(); else open();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", buildModal);
  } else {
    buildModal();
  }
})();
