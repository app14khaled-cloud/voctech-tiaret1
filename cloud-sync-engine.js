/* VOCTECH TIARET OS V176 — Real Cloud Sync Engine (Firebase Auth + Cloud Firestore)
   Connects all ERP, Correspondence, Finance, Assets, HR, Certificates & Audit modules
   to the user's real Firestore project (voctech-tiaret) matching firestore.rules */
(function () {
  "use strict";

  const CLOUD_ROOT = "erp_v107";
  const SNAP_DOC = "snapshot_v175";
  const LS_AUTO = "tiaret_os_v175_cloud_autosync";
  const LS_LAST = "tiaret_os_v175_cloud_last_sync";

  const COLLECTIONS = [
    { name: "correspondence_archive", lsKey: "tiaret_os_v170_correspondence_archive", label: "سجل المراسلات" },
    { name: "trainees", lsKey: "tiaret_os_v172_trainees", label: "المتربصون والمداولات" },
    { name: "hr_records", lsKey: "tiaret_os_v172_hr_records", label: "الموارد البشرية" },
    { name: "verified_certs", lsKey: "tiaret_os_v172_verified_certs", label: "بصمات الشهادات SHA-256" },
    { name: "tickets", lsKey: "tiaret_os_v172_tickets", label: "الطعون والمواعيد" },
    { name: "budget_lines", lsKey: "tiaret_os_v173_budget_lines", label: "الميزانية والمحاسبة" },
    { name: "assets_inventory", lsKey: "tiaret_os_v173_assets_inventory", label: "جرد العتاد والمخزون" },
    { name: "audit_log", lsKey: "tiaret_os_v173_erp_audit", label: "سجل التدقيق" }
  ];

  const $ = (id) => document.getElementById(id);
  let unsubs = [];

  function readLS(key) {
    try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; }
  }
  function writeLS(key, val) {
    if (Array.isArray(val)) localStorage.setItem(key, JSON.stringify(val));
  }

  function getFirebaseReady() {
    if (typeof window.firebase === "undefined" || !firebase.apps || !firebase.apps.length) {
      return { ok: false, reason: "لم يتم تهيئة Firebase بعد — أدخل إعدادات مشروع voctech-tiaret من شاشة الدخول أولاً." };
    }
    const auth = firebase.auth ? firebase.auth() : null;
    const db = firebase.firestore ? firebase.firestore() : null;
    const user = auth && auth.currentUser ? auth.currentUser : null;
    if (!db) return { ok: false, reason: "مكتبة Firestore غير متاحة في المتصفح." };
    if (!user) return { ok: false, reason: "يجب تسجيل الدخول بحساب Firebase (البريد الإلكتروني + كلمة المرور) للمزامنة السحابية." };
    return { ok: true, db, user };
  }

  function setStatus(msg, color) {
    const el = $("cloud-sync-status");
    if (el) { el.textContent = msg; el.style.color = color || "#e2e8f0"; }
    const badge = $("nav-open-cloud");
    if (badge && msg.startsWith("☁ متصل")) badge.style.borderColor = "#34d399";
  }

  function renderTable(remoteCounts) {
    const box = $("cloud-sync-table");
    if (!box) return;
    const rows = COLLECTIONS.map((c) => {
      const localCount = readLS(c.lsKey).length;
      const rem = remoteCounts && typeof remoteCounts[c.name] === "number" ? remoteCounts[c.name] : "—";
      return `<tr>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.18);">${c.label}</td>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.18);font-family:monospace;">${c.name}</td>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.18);font-weight:700;">${localCount}</td>
        <td style="padding:7px;border-bottom:1px solid rgba(148,163,184,.18);color:#38bdf8;font-weight:700;">${rem}</td>
      </tr>`;
    }).join("");
    box.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.82rem;">
      <thead><tr style="text-align:right;opacity:.8;">
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">الوحدة</th>
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">المجموعة السحابية</th>
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">محلياً</th>
        <th style="padding:7px;border-bottom:1px solid rgba(148,163,184,.35);">في السحابة</th>
      </tr></thead><tbody>${rows}</tbody></table>`;
  }

  async function pushAll() {
    const ctx = getFirebaseReady();
    if (!ctx.ok) { setStatus("⚠️ " + ctx.reason, "#fbbf24"); return; }
    setStatus("⏳ جارٍ رفع جميع الوحدات إلى Firestore…", "#38bdf8");
    const counts = {};
    try {
      for (const c of COLLECTIONS) {
        const items = readLS(c.lsKey);
        counts[c.name] = items.length;
        await ctx.db.collection(CLOUD_ROOT).doc(c.name).collection("records").doc(SNAP_DOC).set({
          items,
          count: items.length,
          version: "V176",
          updatedBy: ctx.user.email || ctx.user.uid,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      }
      const ts = new Date().toLocaleString("ar-DZ");
      localStorage.setItem(LS_LAST, ts);
      setStatus(`☁ تم الرفع إلى سحابة voctech-tiaret بنجاح (${ts}) — حساب: ${ctx.user.email}`, "#34d399");
      renderTable(counts);
    } catch (err) {
      setStatus("❌ تعذّر الرفع إلى Firestore: تحقق من نشر firestore.rules وتفعيل الحساب. (" + (err && err.code || "error") + ")", "#f87171");
    }
  }

  async function pullAll() {
    const ctx = getFirebaseReady();
    if (!ctx.ok) { setStatus("⚠️ " + ctx.reason, "#fbbf24"); return; }
    setStatus("⏳ جارٍ سحب البيانات من Firestore…", "#38bdf8");
    const counts = {};
    let loadedDocs = 0;
    try {
      for (const c of COLLECTIONS) {
        const snap = await ctx.db.collection(CLOUD_ROOT).doc(c.name).collection("records").doc(SNAP_DOC).get();
        if (snap.exists) {
          const data = snap.data() || {};
          if (Array.isArray(data.items)) {
            writeLS(c.lsKey, data.items);
            counts[c.name] = data.items.length;
            loadedDocs++;
          } else {
            counts[c.name] = 0;
          }
        } else {
          counts[c.name] = 0;
        }
      }
      const ts = new Date().toLocaleString("ar-DZ");
      localStorage.setItem(LS_LAST, ts);
      setStatus(`☁ تم السحب من السحابة بنجاح (${loadedDocs} مجموعات محيّنة · ${ts}) — أعد فتح أي وحدة لرؤية التحديثات.`, "#34d399");
      renderTable(counts);
    } catch (err) {
      setStatus("❌ تعذّر السحب من Firestore: تحقق من الصلاحيات وfirestore.rules. (" + (err && err.code || "error") + ")", "#f87171");
    }
  }

  function toggleAutoSync(on) {
    unsubs.forEach((u) => { try { u(); } catch {} });
    unsubs = [];
    localStorage.setItem(LS_AUTO, on ? "1" : "0");
    if (!on) {
      setStatus("تم إيقاف المزامنة اللحظية التلقائية.", "#94a3b8");
      return;
    }
    const ctx = getFirebaseReady();
    if (!ctx.ok) { setStatus("⚠️ " + ctx.reason, "#fbbf24"); return; }
    try {
      COLLECTIONS.forEach((c) => {
        const u = ctx.db.collection(CLOUD_ROOT).doc(c.name).collection("records").doc(SNAP_DOC)
          .onSnapshot((snap) => {
            if (!snap.exists) return;
            const d = snap.data() || {};
            if (Array.isArray(d.items)) {
              writeLS(c.lsKey, d.items);
              renderTable();
            }
          });
        unsubs.push(u);
      });
      setStatus("☁ متصل — المزامنة اللحظية التلقائية مفعّلة مع voctech-tiaret", "#34d399");
    } catch {
      setStatus("⚠️ تعذّر تفعيل المزامنة اللحظية.", "#fbbf24");
    }
  }

  function buildUI() {
    if ($("cloud-sync-modal")) return;

    // Prominent Cloud button inside main <nav> bar
    const nav = document.querySelector("nav.codex-nav");
    if (nav && !$("nav-open-cloud")) {
      const nb = document.createElement("button");
      nb.type = "button";
      nb.id = "nav-open-cloud";
      nb.textContent = "☁ السحابة الحقيقية";
      nb.style.cssText = "border:1px solid rgba(56,189,248,.85);background:rgba(14,165,233,.2);color:#e0f2fe;font-weight:800;";
      nav.appendChild(nb);
    }

    const modal = document.createElement("div");
    modal.id = "cloud-sync-modal";
    modal.style.cssText = "display:none;position:fixed;inset:0;z-index:9998;background:rgba(2,6,23,.86);align-items:center;justify-content:center;padding:10px;";
    modal.innerHTML = `
      <div style="width:min(760px,96vw);max-height:92dvh;overflow-y:auto;background:#0f172a;color:#e2e8f0;border:1px solid rgba(56,189,248,.55);border-radius:14px;padding:16px;direction:rtl;font-family:inherit;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <h3 style="margin:0;font-size:1.05rem;">الفضاء السحابي الحقيقي — Firebase Cloud Firestore (voctech-tiaret)</h3>
            <div style="font-size:.76rem;opacity:.78;margin-top:2px;">مزامنة فعلية بين الهاتف والحاسوب ومختلف المؤسسات عبر حساب Firebase وقواعد الأمان <code>firestore.rules</code></div>
          </div>
          <button type="button" id="cloud-close" style="background:transparent;border:1px solid rgba(148,163,184,.4);color:#e2e8f0;border-radius:8px;padding:6px 12px;cursor:pointer;">إغلاق</button>
        </div>

        <div id="cloud-sync-status" style="padding:10px 12px;border-radius:10px;background:rgba(30,41,59,.75);border:1px solid rgba(56,189,248,.3);font-size:.83rem;margin-bottom:12px;">
          جاهز للتحقق من الاتصال…
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
          <button type="button" id="cloud-push-btn" style="padding:9px 14px;border-radius:9px;border:1px solid #34d399;background:rgba(52,211,153,.2);color:#ecfdf5;font-weight:700;cursor:pointer;">⬆ رفع كل البيانات إلى السحابة</button>
          <button type="button" id="cloud-pull-btn" style="padding:9px 14px;border-radius:9px;border:1px solid #38bdf8;background:rgba(56,189,248,.2);color:#e0f2fe;font-weight:700;cursor:pointer;">⬇ سحب أحدث البيانات من السحابة</button>
          <label style="display:flex;align-items:center;gap:6px;font-size:.82rem;cursor:pointer;">
            <input type="checkbox" id="cloud-auto-toggle" />
            مزامنة لحظية تلقائية
          </label>
        </div>

        <div id="cloud-sync-table" style="overflow-x:auto;margin-bottom:10px;"></div>
        <div style="font-size:.76rem;opacity:.76;line-height:1.6;">
          <b>لتفعيل الفضاء السحابي الحقيقي بالكامل:</b> تأكّد من تسجيل الدخول ببريد Firebase من شاشة الدخول، ومن نشر ملف <code>firestore.rules</code> داخل لوحة تحكم Firebase لمشروع <code>voctech-tiaret</code>.
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const open = () => {
      modal.style.display = "flex";
      const ctx = getFirebaseReady();
      const last = localStorage.getItem(LS_LAST);
      if (ctx.ok) {
        setStatus(`☁ متصل بمشروع voctech-tiaret — الحساب النشط: ${ctx.user.email}${last ? " · آخر مزامنة: " + last : ""}`, "#34d399");
      } else {
        setStatus("⚠️ " + ctx.reason, "#fbbf24");
      }
      renderTable();
    };
    const close = () => { modal.style.display = "none"; };

    if ($("nav-open-cloud")) $("nav-open-cloud").addEventListener("click", open);
    $("cloud-close").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    $("cloud-push-btn").addEventListener("click", pushAll);
    $("cloud-pull-btn").addEventListener("click", pullAll);
    const autoEl = $("cloud-auto-toggle");
    autoEl.checked = localStorage.getItem(LS_AUTO) === "1";
    autoEl.addEventListener("change", (e) => toggleAutoSync(e.target.checked));
    if (autoEl.checked) setTimeout(() => toggleAutoSync(true), 1500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", buildUI);
  } else {
    buildUI();
  }
})();
