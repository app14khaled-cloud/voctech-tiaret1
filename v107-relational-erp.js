/* VOCTECH V110 — Relational ERP Core + Audit Trail + WebCrypto AES-GCM Backup
 * Addresses the 6 missing administrative modules without fake demo data:
 *   1. trainees (المتربصون والأفواج والغيابات)
 *   2. scholarships (المنح وشبه الرواتب — linked to traineeId)
 *   3. payroll (الأجور والمردودية والمخلفات — linked to real state.staff)
 *   4. budget (الميزانية والاعتمادات والالتزامات — auto-balance & overdraft guard)
 *   5. equipment (التجهيزات والجرد والصيانة — linked to real institutions)
 *   6. subjects (المواد التعليمية — linked to specialty/teacher/hours)
 *   + Immutable per-record Audit Trail (auditLog) + Optional AES-GCM Backup.
 */
(() => {
  "use strict";
  if (window.__v107ErpLoaded) return;
  window.__v107ErpLoaded = true;

  const isPortal = () => /(?:^|[?&])portal=/.test(location.search || "");
  const KEY = "voctech_v107_erp";
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  const uid = () => "r_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

  const EMPTY_DB = () => ({
    schemaVersion: 107,
    trainees: [],
    scholarships: [],
    payroll: [],
    budget: [],
    equipment: [],
    subjects: [],
    auditLog: [],
  });

  let DB = EMPTY_DB();
  let activeTab = "trainees";

  function loadDB() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (raw && typeof raw === "object") {
        DB = { ...EMPTY_DB(), ...raw, schemaVersion: 107 };
      }
    } catch (_) {
      DB = EMPTY_DB();
    }
  }

  function saveDB() {
    try {
      localStorage.setItem(KEY, JSON.stringify(DB));
    } catch (e) {
      alert("تعذّر الحفظ المحلي: " + (e?.message || e));
    }
  }

  function getActor() {
    try {
      if (typeof firebase !== "undefined" && firebase.auth && firebase.auth().currentUser) {
        return firebase.auth().currentUser.email || "admin";
      }
    } catch (_) {}
    return "local_admin";
  }

  function logAudit(entity, recordId, action, beforeObj, afterObj) {
    DB.auditLog.unshift({
      id: uid(),
      at: new Date().toISOString(),
      actor: getActor(),
      entity,
      recordId,
      action,
      before: beforeObj ? JSON.stringify(beforeObj) : null,
      after: afterObj ? JSON.stringify(afterObj) : null,
    });
    if (DB.auditLog.length > 500) DB.auditLog.length = 500;
  }

  function getInstitutions() {
    const raw = (typeof state !== "undefined" && state && Array.isArray(state.institutions)) ? state.institutions : [];
    return raw.filter((i) => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
  }

  function getStaff() {
    return (typeof state !== "undefined" && state && Array.isArray(state.staff)) ? state.staff : [];
  }

  const TAB_META = {
    trainees: { label: "المتربصون والأفواج", icon: "🎓" },
    scholarships: { label: "المنح وشبه الرواتب", icon: "💳" },
    payroll: { label: "الأجور والمردودية", icon: "💼" },
    budget: { label: "الميزانية والالتزامات", icon: "📊" },
    equipment: { label: "التجهيزات والجرد", icon: "🛠️" },
    subjects: { label: "المواد التعليمية", icon: "📚" },
    audit: { label: "سجل التتبع (Audit)", icon: "🧾" },
  };

  // --- Optional AES-GCM Encrypted Backup (Web Crypto API) ---
  async function deriveKey(password, salt) {
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  window.v107ExportEncryptedBackup = async () => {
    if (!window.crypto || !crypto.subtle) {
      alert("متصفحك لا يدعم Web Crypto API للتشفير.");
      return;
    }
    const pw = prompt("أدخل كلمة مرور قوية لتشفير النسخة الاحتياطية (لا تُحفظ في التطبيق):");
    if (!pw || pw.length < 6) {
      alert("يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.");
      return;
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(pw, salt);
    const payload = new TextEncoder().encode(JSON.stringify(DB));
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, payload));
    const out = {
      format: "VOCTECH-V110-AESGCM",
      salt: btoa(String.fromCharCode(...salt)),
      iv: btoa(String.fromCharCode(...iv)),
      data: btoa(String.fromCharCode(...cipher)),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `voctech_erp_v107_encrypted_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300);
  };

  window.v107ImportEncryptedBackup = async (file) => {
    if (!file) return;
    const pw = prompt("أدخل كلمة مرور فك التشفير:");
    if (!pw) return;
    try {
      const obj = JSON.parse(await file.text());
      if (obj.format !== "VOCTECH-V110-AESGCM") throw new Error("تنسيق غير مدعوم");
      const b2u = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
      const key = await deriveKey(pw, b2u(obj.salt));
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b2u(obj.iv) }, key, b2u(obj.data));
      const parsed = JSON.parse(new TextDecoder().decode(plain));
      if (!confirm("استبدال قاعدة التسيير المترابطة الحالية بالنسخة المستوردة؟")) return;
      const beforeCount = DB.auditLog.length;
      DB = { ...EMPTY_DB(), ...parsed, schemaVersion: 107 };
      logAudit("system", "backup_restore", "IMPORT", { auditCount: beforeCount }, { schemaVersion: 107 });
      saveDB();
      window.v107RenderTab();
      alert("✅ تم فك التشفير والاستيراد بنجاح.");
    } catch (e) {
      alert("❌ فشل فك التشفير أو الملف غير صالح: " + (e?.message || e));
    }
  };

  window.v107ExportTabCSV = () => {
    const key = activeTab === "audit" ? "auditLog" : activeTab;
    const list = DB[key] || [];
    if (!list.length) {
      alert("لا توجد سجلات للتصدير في هذا التبويب.");
      return;
    }
    const cols = Array.from(new Set(list.flatMap((r) => Object.keys(r))));
    const csv = "\uFEFF" + [
      cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(","),
      ...list.map((r) => cols.map((c) => `"${String(r[c] ?? "").replace(/"/g, '""')}"`).join(",")),
    ].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `voctech_v107_${key}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300);
  };

  window.v107DeleteRecord = (entity, id) => {
    if (entity === "auditLog") return; // Immutable
    if (!confirm("حذف هذا السجل؟ (يُحفظ أثر الحذف في سجل التتبع)")) return;
    const idx = (DB[entity] || []).findIndex((x) => x.id === id);
    if (idx === -1) return;
    const [removed] = DB[entity].splice(idx, 1);
    logAudit(entity, id, "DELETE", removed, null);
    saveDB();
    window.v107RenderTab();
  };

  window.v107AddRecord = (entity, e) => {
    if (e && e.preventDefault) e.preventDefault();
    const g = (id) => (document.getElementById(id)?.value || "").trim();
    let rec = null;

    if (entity === "trainees") {
      const name = g("erp-tr-name");
      if (!name) return alert("أدخل اسم المتربص أو المتمهن.");
      rec = {
        id: uid(),
        name,
        instId: g("erp-tr-inst"),
        spec: g("erp-tr-spec"),
        group: g("erp-tr-group") || "فوج 1",
        status: g("erp-tr-status") || "مسجّل",
        absences: num(g("erp-tr-abs")),
        createdAt: new Date().toISOString(),
      };
    } else if (entity === "scholarships") {
      const traineeId = g("erp-sc-tr");
      if (!traineeId) return alert("اختر متربصاً مسجلاً أولاً (ترابط إلزامي).");
      rec = {
        id: uid(),
        traineeId,
        type: g("erp-sc-type") || "منحة تربص",
        month: g("erp-sc-month") || new Date().toISOString().slice(0, 7),
        amount: num(g("erp-sc-amt")),
        status: g("erp-sc-status") || "قيد المعالجة",
        createdAt: new Date().toISOString(),
      };
    } else if (entity === "payroll") {
      const staffId = g("erp-py-staff");
      if (!staffId) return alert("أدخل مرجع أو اسم الأستاذ المرتبط بالحجم الساعي.");
      rec = {
        id: uid(),
        staffId,
        period: g("erp-py-period") || new Date().toISOString().slice(0, 7),
        hours: num(g("erp-py-hours")),
        base: num(g("erp-py-base")),
        bonus: num(g("erp-py-bonus")),
        arrears: num(g("erp-py-arr")),
        total: num(g("erp-py-base")) + num(g("erp-py-bonus")) + num(g("erp-py-arr")),
        createdAt: new Date().toISOString(),
      };
    } else if (entity === "budget") {
      const chapter = g("erp-bg-ch");
      const allocated = num(g("erp-bg-all"));
      const committed = num(g("erp-bg-com"));
      const consumed = num(g("erp-bg-con"));
      if (!chapter) return alert("أدخل باب أو بند الميزانية.");
      if (committed > allocated || consumed > allocated) {
        return alert("⛔ منع التجاوز: الملتزم به أو المستهلك يتجاوز الاعتماد المالي المخصص.");
      }
      rec = {
        id: uid(),
        chapter,
        allocated,
        committed,
        consumed,
        remaining: allocated - Math.max(committed, consumed),
        year: g("erp-bg-yr") || "2027",
        createdAt: new Date().toISOString(),
      };
    } else if (entity === "equipment") {
      const name = g("erp-eq-name");
      if (!name) return alert("أدخل اسم التجهيز.");
      rec = {
        id: uid(),
        code: g("erp-eq-code") || ("INV-" + Date.now().toString().slice(-5)),
        name,
        instId: g("erp-eq-inst"),
        state: g("erp-eq-state") || "صالح",
        note: g("erp-eq-note"),
        createdAt: new Date().toISOString(),
      };
    } else if (entity === "subjects") {
      const title = g("erp-sb-title");
      if (!title) return alert("أدخل اسم المادة التعليمية.");
      rec = {
        id: uid(),
        title,
        spec: g("erp-sb-spec"),
        teacher: g("erp-sb-teacher"),
        hours: num(g("erp-sb-hours")),
        createdAt: new Date().toISOString(),
      };
    }

    if (!rec) return;
    DB[entity].unshift(rec);
    logAudit(entity, rec.id, "CREATE", null, rec);
    saveDB();
    window.v107RenderTab();
  };

  window.v107SetTab = (t) => {
    activeTab = t;
    document.querySelectorAll("[data-v107-tab]").forEach((b) => {
      const on = b.getAttribute("data-v107-tab") === t;
      b.className = on
        ? "px-3 py-1.5 rounded-xl bg-[#e5b869] text-[#060911] font-extrabold text-[11px] whitespace-nowrap"
        : "px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-bold text-[11px] whitespace-nowrap hover:bg-white/10";
    });
    window.v107RenderTab();
  };

  const instOpts = () => getInstitutions().map((i) => `<option value="${esc(i.id ?? i.code)}">${esc(i.name || i.code)}</option>`).join("");
  const staffOpts = () => getStaff().map((s) => `<option value="${esc(s.id || s.name)}">${esc(s.name || s.id)} (${esc(s.completedHours ?? s.done ?? 0)} س)</option>`).join("");
  const traineeOpts = () => DB.trainees.map((t) => `<option value="${esc(t.id)}">${esc(t.name)} — ${esc(t.spec || "—")}</option>`).join("");
  const instName = (id) => {
    const f = getInstitutions().find((i) => String(i.id ?? i.code) === String(id));
    return f ? (f.name || f.code) : (id || "—");
  };
  const trName = (id) => {
    const f = DB.trainees.find((t) => t.id === id);
    return f ? f.name : (id || "—");
  };

  window.v107RenderTab = () => {
    const body = document.getElementById("v107-body");
    if (!body) return;

    if (activeTab === "trainees") {
      body.innerHTML = `
        <form onsubmit="v107AddRecord('trainees',event)" class="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/10 mb-3">
          <input id="erp-tr-name" placeholder="اسم المتربص / المتمهن *" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11.5px] text-white" />
          <select id="erp-tr-inst" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white">${instOpts() || '<option value="">أدخل مؤسسة أولاً</option>'}</select>
          <input id="erp-tr-spec" placeholder="التخصص (مثال: BTS إعلام آلي)" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11.5px] text-white" />
          <input id="erp-tr-group" placeholder="الفوج (مثال: فوج 1)" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11.5px] text-white" />
          <select id="erp-tr-status" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white">
            <option>مسجّل</option><option>قيد التكوين</option><option>مؤجّل</option><option>متخرّج</option><option>منقطع</option>
          </select>
          <div class="flex gap-1.5">
            <input id="erp-tr-abs" type="number" min="0" value="0" placeholder="الغيابات" class="w-24 px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
            <button type="submit" class="flex-1 py-1.5 rounded-lg bg-[#e5b869] text-[#060911] font-extrabold text-[11px]">+ إضافة</button>
          </div>
        </form>
        <div class="space-y-1.5">${DB.trainees.map((r) => `
          <div class="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div><b class="text-[#f5d694]">${esc(r.name)}</b> · ${esc(r.spec || "—")} · ${esc(r.group)} <div class="text-[10px] text-slate-400">🏛️ ${esc(instName(r.instId))} · الحالة: ${esc(r.status)} · الغيابات: ${esc(r.absences)}</div></div>
            <button type="button" onclick="v107DeleteRecord('trainees','${esc(r.id)}')" class="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">حذف</button>
          </div>`).join("") || '<div class="text-center text-slate-400 py-8 text-xs">لا توجد سجلات متربصين بعد — أضف أول سجل حقيقي من الأعلى.</div>'}</div>`;
      return;
    }

    if (activeTab === "scholarships") {
      const total = DB.scholarships.reduce((a, x) => a + num(x.amount), 0);
      body.innerHTML = `
        <form onsubmit="v107AddRecord('scholarships',event)" class="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/10 mb-3">
          <select id="erp-sc-tr" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white">${traineeOpts() || '<option value="">أضف متربصاً أولاً</option>'}</select>
          <select id="erp-sc-type" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white"><option>منحة تربص</option><option>شبه راتب تمهين</option></select>
          <input id="erp-sc-month" type="month" value="${new Date().toISOString().slice(0, 7)}" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <input id="erp-sc-amt" type="number" min="0" placeholder="المبلغ (د.ج)" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11.5px] text-white" />
          <select id="erp-sc-status" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white"><option>قيد المعالجة</option><option>مصروف</option><option>موقوف</option></select>
          <button type="submit" class="py-1.5 rounded-lg bg-[#e5b869] text-[#060911] font-extrabold text-[11px]">+ تسجيل منحة</button>
        </form>
        <div class="text-[11px] text-emerald-300 mb-2">إجمالي المنح المسجّلة: <b>${total.toLocaleString("fr-DZ")} د.ج</b></div>
        <div class="space-y-1.5">${DB.scholarships.map((r) => `
          <div class="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2 text-[11px]">
            <div><b class="text-[#f5d694]">${esc(trName(r.traineeId))}</b> · ${esc(r.type)} · ${esc(r.month)} · <b class="text-emerald-300">${num(r.amount).toLocaleString("fr-DZ")} د.ج</b> (${esc(r.status)})</div>
            <button type="button" onclick="v107DeleteRecord('scholarships','${esc(r.id)}')" class="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">حذف</button>
          </div>`).join("") || '<div class="text-center text-slate-400 py-8 text-xs">لا توجد سجلات منح بعد.</div>'}</div>`;
      return;
    }

    if (activeTab === "payroll") {
      const opts = staffOpts();
      const total = DB.payroll.reduce((a, x) => a + num(x.total), 0);
      body.innerHTML = `
        <form onsubmit="v107AddRecord('payroll',event)" class="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/10 mb-3">
          ${opts ? `<select id="erp-py-staff" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white">${opts}</select>` : `<input id="erp-py-staff" placeholder="اسم الأستاذ أو رقمه *" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11.5px] text-white" />`}
          <input id="erp-py-period" type="month" value="${new Date().toISOString().slice(0, 7)}" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <input id="erp-py-hours" type="number" min="0" placeholder="الحجم الساعي" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <input id="erp-py-base" type="number" min="0" placeholder="الأجر الأساسي (د.ج)" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <input id="erp-py-bonus" type="number" min="0" placeholder="المردودية (د.ج)" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <div class="flex gap-1.5">
            <input id="erp-py-arr" type="number" min="0" placeholder="مخلفات" class="w-24 px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
            <button type="submit" class="flex-1 py-1.5 rounded-lg bg-[#e5b869] text-[#060911] font-extrabold text-[11px]">+ إضافة</button>
          </div>
        </form>
        <div class="text-[11px] text-emerald-300 mb-2">الإجمالي المسجّل: <b>${total.toLocaleString("fr-DZ")} د.ج</b></div>
        <div class="space-y-1.5">${DB.payroll.map((r) => `
          <div class="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2 text-[11px]">
            <div><b class="text-[#f5d694]">${esc(r.staffId)}</b> · ${esc(r.period)} · ${esc(r.hours)} س · الصافي المسجّل: <b class="text-emerald-300">${num(r.total).toLocaleString("fr-DZ")} د.ج</b></div>
            <button type="button" onclick="v107DeleteRecord('payroll','${esc(r.id)}')" class="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">حذف</button>
          </div>`).join("") || '<div class="text-center text-slate-400 py-8 text-xs">لا توجد سجلات أجور أو مردودية بعد.</div>'}</div>`;
      return;
    }

    if (activeTab === "budget") {
      const sumA = DB.budget.reduce((a, x) => a + num(x.allocated), 0);
      const sumR = DB.budget.reduce((a, x) => a + num(x.remaining), 0);
      body.innerHTML = `
        <form onsubmit="v107AddRecord('budget',event)" class="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/10 mb-3">
          <input id="erp-bg-ch" placeholder="الباب / البند *" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11.5px] text-white" />
          <input id="erp-bg-yr" value="2027" placeholder="السنة المالية" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <input id="erp-bg-all" type="number" min="0" placeholder="الاعتماد المخصص (د.ج)" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <input id="erp-bg-com" type="number" min="0" placeholder="الملتزم به (د.ج)" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <input id="erp-bg-con" type="number" min="0" placeholder="المستهلك (د.ج)" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <button type="submit" class="py-1.5 rounded-lg bg-[#e5b869] text-[#060911] font-extrabold text-[11px]">+ إضافة بند</button>
        </form>
        <div class="text-[11px] text-slate-200 mb-2">الاعتمادات: <b class="text-[#f5d694]">${sumA.toLocaleString("fr-DZ")} د.ج</b> · المتبقي: <b class="text-emerald-300">${sumR.toLocaleString("fr-DZ")} د.ج</b></div>
        <div class="space-y-1.5">${DB.budget.map((r) => `
          <div class="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2 text-[11px]">
            <div><b class="text-[#f5d694]">${esc(r.chapter)}</b> (${esc(r.year)}) — اعتماد: ${num(r.allocated).toLocaleString("fr-DZ")} | التزام: ${num(r.committed).toLocaleString("fr-DZ")} | استهلاك: ${num(r.consumed).toLocaleString("fr-DZ")} | متبقٍ: <b class="text-emerald-300">${num(r.remaining).toLocaleString("fr-DZ")} د.ج</b></div>
            <button type="button" onclick="v107DeleteRecord('budget','${esc(r.id)}')" class="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">حذف</button>
          </div>`).join("") || '<div class="text-center text-slate-400 py-8 text-xs">لا توجد بنود ميزانية مسجّلة بعد.</div>'}</div>`;
      return;
    }

    if (activeTab === "equipment") {
      body.innerHTML = `
        <form onsubmit="v107AddRecord('equipment',event)" class="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/10 mb-3">
          <input id="erp-eq-code" placeholder="رقم الجرد" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <input id="erp-eq-name" placeholder="اسم التجهيز / العتاد *" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11.5px] text-white" />
          <select id="erp-eq-inst" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white">${instOpts() || '<option value="">اختر مؤسسة</option>'}</select>
          <select id="erp-eq-state" class="px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white"><option>صالح</option><option>قيد الصيانة</option><option>معطّل</option><option>محوّل</option></select>
          <input id="erp-eq-note" placeholder="ملاحظة الصيانة أو الحركة" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <button type="submit" class="py-1.5 rounded-lg bg-[#e5b869] text-[#060911] font-extrabold text-[11px]">+ إضافة عتاد</button>
        </form>
        <div class="space-y-1.5">${DB.equipment.map((r) => `
          <div class="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2 text-[11px]">
            <div><span class="font-mono text-slate-400">${esc(r.code)}</span> <b class="text-[#f5d694]">${esc(r.name)}</b> · ${esc(instName(r.instId))} · الحالة: ${esc(r.state)} ${r.note ? "· " + esc(r.note) : ""}</div>
            <button type="button" onclick="v107DeleteRecord('equipment','${esc(r.id)}')" class="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">حذف</button>
          </div>`).join("") || '<div class="text-center text-slate-400 py-8 text-xs">لا توجد تجهيزات مسجّلة في الجرد بعد.</div>'}</div>`;
      return;
    }

    if (activeTab === "subjects") {
      body.innerHTML = `
        <form onsubmit="v107AddRecord('subjects',event)" class="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/10 mb-3">
          <input id="erp-sb-title" placeholder="اسم المادة *" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11.5px] text-white" />
          <input id="erp-sb-spec" placeholder="التخصص" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <input id="erp-sb-teacher" placeholder="الأستاذ المكلّف" class="px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
          <div class="flex gap-1.5">
            <input id="erp-sb-hours" type="number" min="0" value="0" placeholder="ساعات" class="w-20 px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-[11px] text-white" />
            <button type="submit" class="flex-1 py-1.5 rounded-lg bg-[#e5b869] text-[#060911] font-extrabold text-[11px]">+ إضافة</button>
          </div>
        </form>
        <div class="space-y-1.5">${DB.subjects.map((r) => `
          <div class="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2 text-[11px]">
            <div><b class="text-[#f5d694]">${esc(r.title)}</b> · ${esc(r.spec || "—")} · ${esc(r.teacher || "—")} · <b>${esc(r.hours)} س</b></div>
            <button type="button" onclick="v107DeleteRecord('subjects','${esc(r.id)}')" class="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">حذف</button>
          </div>`).join("") || '<div class="text-center text-slate-400 py-8 text-xs">لا توجد مواد تعليمية مسجّلة بعد.</div>'}</div>`;
      return;
    }

    if (activeTab === "audit") {
      body.innerHTML = `
        <div class="text-[11px] text-amber-300 mb-2">سجل غير قابل للحذف أو التعديل — يحفظ آخر 500 عملية (من، متى، نوع العملية، القيمة قبل وبعد).</div>
        <div class="space-y-1.5">${DB.auditLog.slice(0, 100).map((a) => `
          <div class="p-2 rounded-lg bg-black/30 border border-white/10 text-[10.5px] font-mono">
            <span class="text-[#f5d694] font-bold">${esc(a.action)}</span> · <span class="text-sky-300">${esc(a.entity)}</span> · ${esc(a.recordId)} · <span class="text-slate-400">${esc(a.at.slice(0, 19).replace("T", " "))}</span> · ${esc(a.actor)}
          </div>`).join("") || '<div class="text-center text-slate-400 py-8 text-xs">السجل فارغ حالياً.</div>'}</div>`;
    }
  };

  window.openV110ErpModal = () => {
    if (isPortal()) return;
    loadDB();
    let m = document.getElementById("v107-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v107-modal";
      m.className = "fixed inset-0 z-[9996] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4";
      m.onclick = (e) => { if (e.target.id === "v107-modal") m.classList.add("hidden"); };
      document.body.appendChild(m);
    }

    m.innerHTML = `
      <div class="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-[#0c1322] border border-[#e5b869]/45 shadow-2xl overflow-hidden text-slate-100" dir="rtl">
        <div class="p-3 sm:p-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#060911]">
          <div>
            <div class="flex items-center gap-2">
              <span class="text-lg">🏦</span>
              <span class="font-black text-sm sm:text-base text-[#f5d694]">نواة التسيير الإداري المترابطة (ERP)</span>
              <span class="px-2 py-0.5 rounded-full bg-[#e5b869] text-[#060911] text-[10px] font-black font-mono">V110</span>
            </div>
            <div class="text-[10.5px] text-slate-400 mt-0.5">متربصون · منح · أجور · ميزانية · تجهيزات · مواد + سجل تتبع وتشفير AES-GCM</div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" onclick="v107ExportTabCSV()" class="px-2.5 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[10.5px] font-bold">⬇ CSV</button>
            <button type="button" onclick="v107ExportEncryptedBackup()" class="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10.5px] font-bold">🔐 نسخة مشفّرة</button>
            <label class="px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/20 text-white text-[10.5px] font-bold cursor-pointer">
              📂 استيراد مشفّر
              <input type="file" accept=".json" class="hidden" onchange="v107ImportEncryptedBackup(this.files[0]);this.value=''" />
            </label>
            <button type="button" onclick="document.getElementById('v107-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
          </div>
        </div>
        <div class="px-3 py-2 border-b border-white/10 flex gap-1.5 overflow-x-auto bg-[#0a101d]">
          ${Object.entries(TAB_META).map(([k, v]) => `<button type="button" data-v107-tab="${k}" onclick="v107SetTab('${k}')">${v.icon} ${v.label}</button>`).join("")}
        </div>
        <div id="v107-body" class="flex-1 overflow-y-auto p-3 sm:p-4"></div>
      </div>`;

    m.classList.remove("hidden");
    window.v107SetTab(activeTab);
  };

  loadDB();
})();
