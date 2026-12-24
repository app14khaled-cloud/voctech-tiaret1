/* VOCTECH TIARET OS V172 — Integrated ERP Suite inspired by PROGRES architecture
   Modules: Trainee Registry & Deliberations (WebETU/WebFVE) · Staff/HR Leaves (WebGRH)
            SHA-256 Document Verification (auth style) · Appeals/Appointments (Doléances) */
(function () {
  "use strict";

  const K_TRAINEES = "tiaret_os_v172_trainees";
  const K_HR = "tiaret_os_v172_hr_records";
  const K_CERTS = "tiaret_os_v172_verified_certs";
  const K_TICKETS = "tiaret_os_v172_tickets";

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch { return []; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  async function sha256Hex(text) {
    if (window.crypto && crypto.subtle) {
      const buf = new TextEncoder().encode(text);
      const hash = await crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    }
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).toUpperCase().padStart(8, "0");
  }

  function decide(cc, ex) {
    const a = parseFloat(cc), b = parseFloat(ex);
    if (isNaN(a) || isNaN(b)) return { avg: null, status: "قيد التقييم", color: "#94a3b8" };
    const avg = (a * 0.4 + b * 0.6);
    if (avg >= 10) return { avg: avg.toFixed(2), status: "ناجح (Admis)", color: "#34d399" };
    if (avg >= 7) return { avg: avg.toFixed(2), status: "استدراك (Rattrapage)", color: "#fbbf24" };
    return { avg: avg.toFixed(2), status: "معيد (Ajourné)", color: "#f87171" };
  }

  function collectInsts() {
    const set = new Set();
    try { (window.INSTS || []).forEach((x) => { const n = (x.name || x.in || "").trim(); if (n) set.add(n); }); } catch {}
    try { ((window.__v104Catalog && window.__v104Catalog.tiaretOffers) || []).forEach((o) => { if (o.in) set.add(o.in.trim()); }); } catch {}
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ar"));
  }

  function exportCsv(filename, header, rows) {
    const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
    const csv = "\ufeff" + [header.map(q).join(",")].concat(rows.map((r) => r.map(q).join(","))).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }

  function buildUI() {
    if ($("progres-erp-fab")) return;

    const fab = document.createElement("button");
    fab.id = "progres-erp-fab";
    fab.type = "button";
    fab.title = "المنظومة المندمجة (مستوحاة من PROGRES) — Alt+P";
    fab.textContent = "🎓 ERP";
    fab.style.cssText = "position:fixed;bottom:16px;left:68px;z-index:9990;height:44px;padding:0 14px;border-radius:999px;border:1px solid rgba(52,211,153,.65);background:#0f172a;color:#ecfdf5;font-size:.85rem;font-weight:700;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.45);";
    document.body.appendChild(fab);

    const modal = document.createElement("div");
    modal.id = "progres-erp-modal";
    modal.style.cssText = "display:none;position:fixed;inset:0;z-index:9996;background:rgba(2,6,23,.84);align-items:center;justify-content:center;padding:10px;";

    const instOpts = '<option value="">— اختر المؤسسة —</option>' + collectInsts().map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");

    modal.innerHTML = `
      <div style="width:min(960px,96vw);max-height:92dvh;overflow-y:auto;background:#0f172a;color:#e2e8f0;border:1px solid rgba(52,211,153,.4);border-radius:14px;padding:16px;direction:rtl;font-family:inherit;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;font-size:1.05rem;">المنظومة المندمجة لتسيير التكوين — V172 (مستوحاة من بنية PROGRES)</h3>
            <div style="font-size:.75rem;opacity:.75;margin-top:2px;">المتربصون والمداولات · الموارد البشرية والساعات الإضافية · توثيق الشهادات بـ SHA-256 · الشكاوى والمواعيد</div>
          </div>
          <button type="button" id="erp-close" style="background:transparent;border:1px solid rgba(148,163,184,.4);color:#e2e8f0;border-radius:8px;padding:6px 12px;cursor:pointer;">إغلاق</button>
        </div>

        <div id="erp-tabs" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
          <button type="button" data-erp-tab="etu" style="padding:7px 12px;border-radius:8px;border:1px solid #34d399;background:rgba(52,211,153,.18);color:#e2e8f0;cursor:pointer;font-size:.82rem;">🎓 المتربصون والمداولات</button>
          <button type="button" data-erp-tab="grh" style="padding:7px 12px;border-radius:8px;border:1px solid rgba(148,163,184,.35);background:transparent;color:#e2e8f0;cursor:pointer;font-size:.82rem;">👥 الموارد البشرية</button>
          <button type="button" data-erp-tab="auth" style="padding:7px 12px;border-radius:8px;border:1px solid rgba(148,163,184,.35);background:transparent;color:#e2e8f0;cursor:pointer;font-size:.82rem;">🔐 توثيق الشهادات (SHA-256)</button>
          <button type="button" data-erp-tab="tkt" style="padding:7px 12px;border-radius:8px;border:1px solid rgba(148,163,184,.35);background:transparent;color:#e2e8f0;cursor:pointer;font-size:.82rem;">📮 الطعون والمواعيد</button>
        </div>

        <div id="erp-panel-etu">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:10px;">
            <input id="etu-name" type="text" placeholder="اسم ولقب المتربص" />
            <input id="etu-spec" type="text" placeholder="التخصص (مثال: معلوماتية)" />
            <select id="etu-inst">${instOpts}</select>
            <input id="etu-cc" type="number" step="0.25" min="0" max="20" placeholder="نقطة المراقبة CC /20" />
            <input id="etu-ex" type="number" step="0.25" min="0" max="20" placeholder="نقطة الامتحان /20" />
            <select id="etu-state">
              <option value="نشط">نشط</option>
              <option value="مؤجّل">مؤجّل</option>
              <option value="محوّل">محوّل</option>
              <option value="متخرج">متخرج</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <button type="button" id="etu-add" style="padding:7px 12px;border-radius:8px;border:1px solid #34d399;background:rgba(52,211,153,.2);color:#e2e8f0;cursor:pointer;">+ تسجيل متربص وحساب المداولة</button>
            <input id="etu-search" type="text" placeholder="بحث بالاسم أو الرقم أو التخصص..." style="flex:1;min-width:160px;" />
            <button type="button" id="etu-csv" style="padding:7px 12px;border-radius:8px;border:1px solid #38bdf8;background:rgba(56,189,248,.16);color:#e2e8f0;cursor:pointer;">⬇ تصدير المداولات CSV</button>
          </div>
          <div id="etu-table" style="overflow-x:auto;"></div>
        </div>

        <div id="erp-panel-grh" style="display:none;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:10px;">
            <input id="grh-name" type="text" placeholder="اسم الأستاذ أو الموظف" />
            <input id="grh-role" type="text" placeholder="الصفة / الرتبة" />
            <select id="grh-type">
              <option value="متاح">متاح</option>
              <option value="عطلة سنوية">عطلة سنوية</option>
              <option value="عطلة مرضية">عطلة مرضية</option>
              <option value="مهمة رسمية">مهمة رسمية</option>
              <option value="غياب مبرّر">غياب مبرّر</option>
            </select>
            <input id="grh-hours" type="number" step="0.5" min="0" placeholder="ساعات إضافية" />
            <input id="grh-note" type="text" placeholder="ملاحظة / فترة" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;align-items:center;">
            <button type="button" id="grh-add" style="padding:7px 12px;border-radius:8px;border:1px solid #34d399;background:rgba(52,211,153,.2);color:#e2e8f0;cursor:pointer;">+ إضافة سجل موارد بشرية</button>
            <span id="grh-sum" style="font-size:.82rem;opacity:.85;"></span>
            <button type="button" id="grh-csv" style="padding:7px 12px;border-radius:8px;border:1px solid #38bdf8;background:rgba(56,189,248,.16);color:#e2e8f0;cursor:pointer;margin-right:auto;">⬇ تصدير CSV</button>
          </div>
          <div id="grh-table" style="overflow-x:auto;"></div>
        </div>

        <div id="erp-panel-auth" style="display:none;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:10px;">
            <input id="auth-holder" type="text" placeholder="الاسم الكامل لصاحب الشهادة" />
            <input id="auth-type" type="text" placeholder="نوع الوثيقة (شهادة تسجيل / نجاح...)" />
            <input id="auth-spec" type="text" placeholder="التخصص / الدورة" />
            <button type="button" id="auth-issue" style="padding:7px 12px;border-radius:8px;border:1px solid #34d399;background:rgba(52,211,153,.2);color:#e2e8f0;cursor:pointer;">🔒 إصدار بصمة SHA-256</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <input id="auth-verify-input" type="text" placeholder="الصق بصمة التحقق SHA-256 للتحقق من سلامة الوثيقة..." style="flex:1;min-width:220px;" />
            <button type="button" id="auth-verify-btn" style="padding:7px 12px;border-radius:8px;border:1px solid #fbbf24;background:rgba(251,191,36,.16);color:#e2e8f0;cursor:pointer;">✓ تحقق فوري</button>
          </div>
          <div id="auth-result" style="font-size:.82rem;margin-bottom:10px;min-height:18px;"></div>
          <div id="auth-table" style="overflow-x:auto;"></div>
        </div>

        <div id="erp-panel-tkt" style="display:none;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:10px;">
            <input id="tkt-person" type="text" placeholder="صاحب الطلب / الطعن" />
            <select id="tkt-cat">
              <option value="طعن بيداغوجي">طعن بيداغوجي</option>
              <option value="طلب تحويل">طلب تحويل</option>
              <option value="موعد إداري">موعد إداري</option>
              <option value="شكوى خدمات">شكوى خدمات</option>
            </select>
            <input id="tkt-subj" type="text" placeholder="ملخص الطلب" />
            <select id="tkt-status">
              <option value="جديد">جديد</option>
              <option value="قيد المعالجة">قيد المعالجة</option>
              <option value="مُجاب عنه">مُجاب عنه</option>
              <option value="مُغلق">مُغلق</option>
            </select>
          </div>
          <button type="button" id="tkt-add" style="padding:7px 12px;border-radius:8px;border:1px solid #34d399;background:rgba(52,211,153,.2);color:#e2e8f0;cursor:pointer;margin-bottom:10px;">+ تسجيل طلب / موعد</button>
          <div id="tkt-table" style="overflow-x:auto;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const switchTab = (name) => {
      ["etu", "grh", "auth", "tkt"].forEach((t) => {
        $("erp-panel-" + t).style.display = t === name ? "block" : "none";
      });
      modal.querySelectorAll("[data-erp-tab]").forEach((b) => {
        const active = b.dataset.erpTab === name;
        b.style.borderColor = active ? "#34d399" : "rgba(148,163,184,.35)";
        b.style.background = active ? "rgba(52,211,153,.18)" : "transparent";
      });
    };

    const renderEtu = () => {
      const q = ($("etu-search").value || "").trim().toLowerCase();
      const rows = load(K_TRAINEES).filter((x) => !q || [x.id, x.name, x.spec, x.inst, x.state].join(" ").toLowerCase().includes(q));
      if (!rows.length) {
        $("etu-table").innerHTML = '<div style="opacity:.7;font-size:.82rem;padding:8px;">لا توجد سجلات متربصين بعد.</div>';
        return;
      }
      $("etu-table").innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.8rem;"><thead><tr style="text-align:right;opacity:.8;">
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الرقم</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">المتربص</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">التخصص</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">CC / امتحان</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">المعدل والقرار</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الحالة</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">حذف</th>
      </tr></thead><tbody>${rows.map((x) => {
        const d = decide(x.cc, x.ex);
        return `<tr>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);white-space:nowrap;">${esc(x.id)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.name)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.spec)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.cc || "—")} / ${esc(x.ex || "—")}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);color:${d.color};font-weight:700;">${d.avg !== null ? d.avg + " — " : ""}${d.status}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.state)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);"><button type="button" data-del-etu="${esc(x.id)}" style="padding:3px 8px;font-size:.72rem;">×</button></td>
        </tr>`;
      }).join("")}</tbody></table>`;
      $("etu-table").querySelectorAll("[data-del-etu]").forEach((b) => b.addEventListener("click", () => {
        save(K_TRAINEES, load(K_TRAINEES).filter((x) => x.id !== b.dataset.delEtu));
        renderEtu();
      }));
    };

    const renderGrh = () => {
      const list = load(K_HR);
      const totalH = list.reduce((s, x) => s + (parseFloat(x.hours) || 0), 0);
      $("grh-sum").textContent = `السجلات: ${list.length} · إجمالي الساعات الإضافية: ${totalH.toFixed(1)} سا`;
      if (!list.length) {
        $("grh-table").innerHTML = '<div style="opacity:.7;font-size:.82rem;padding:8px;">لا توجد سجلات موارد بشرية بعد.</div>';
        return;
      }
      $("grh-table").innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.8rem;"><thead><tr style="text-align:right;opacity:.8;">
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الاسم</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الصفة</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الوضعية</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">س. إضافية</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">ملاحظة</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">حذف</th>
      </tr></thead><tbody>${list.map((x) => `<tr>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.name)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.role)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.type)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.hours || "0")}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.note)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);"><button type="button" data-del-grh="${esc(x.id)}" style="padding:3px 8px;font-size:.72rem;">×</button></td>
      </tr>`).join("")}</tbody></table>`;
      $("grh-table").querySelectorAll("[data-del-grh]").forEach((b) => b.addEventListener("click", () => {
        save(K_HR, load(K_HR).filter((x) => x.id !== b.dataset.delGrh));
        renderGrh();
      }));
    };

    const renderAuth = () => {
      const list = load(K_CERTS);
      if (!list.length) {
        $("auth-table").innerHTML = '<div style="opacity:.7;font-size:.82rem;padding:8px;">لم تُصدر أي بصمة تحقق بعد.</div>';
        return;
      }
      $("auth-table").innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.78rem;"><thead><tr style="text-align:right;opacity:.8;">
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">صاحب الوثيقة</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">النوع</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">التاريخ</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">بصمة SHA-256 (أول 20 خانة)</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">نسخ / طباعة</th>
      </tr></thead><tbody>${list.map((x) => `<tr>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.holder)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.type)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);white-space:nowrap;">${esc(x.date)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);font-family:monospace;">${esc(x.hash.slice(0, 20))}…</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);white-space:nowrap;">
          <button type="button" data-copy-hash="${esc(x.hash)}" style="padding:3px 7px;font-size:.72rem;">نسخ</button>
          <button type="button" data-print-cert="${esc(x.hash)}" style="padding:3px 7px;font-size:.72rem;">طباعة</button>
        </td>
      </tr>`).join("")}</tbody></table>`;
      $("auth-table").querySelectorAll("[data-copy-hash]").forEach((b) => b.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(b.dataset.copyHash); $("auth-result").textContent = "✅ نُسخت بصمة SHA-256 كاملةً."; } catch {}
      }));
      $("auth-table").querySelectorAll("[data-print-cert]").forEach((b) => b.addEventListener("click", () => {
        const it = load(K_CERTS).find((x) => x.hash === b.dataset.printCert);
        if (!it) return;
        const w = window.open("", "_blank");
        if (!w) return;
        w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>شهادة موثّقة</title></head>
          <body style="font-family:Arial,sans-serif;direction:rtl;padding:36px;line-height:1.9;border:3px double #0f172a;margin:20px;">
            <h2 style="text-align:center;">${esc(it.type)}</h2>
            <p>تشهد الجهة المصدّرة بأن الوثيقة التالية مسجّلة وموقّعة رقمياً محلياً:</p>
            <ul><li><b>الاسم الكامل:</b> ${esc(it.holder)}</li><li><b>التخصص / الدورة:</b> ${esc(it.spec)}</li><li><b>تاريخ الإصدار:</b> ${esc(it.date)}</li></ul>
            <div style="margin-top:24px;padding:12px;border:1px dashed #334155;font-family:monospace;font-size:11pt;word-break:break-all;"><b>SHA-256:</b> ${esc(it.hash)}</div>
            <p style="text-align:left;margin-top:32px;font-weight:bold;">الإمضاء والختم</p>
          </body></html>`);
        w.document.close();
        w.print();
      }));
    };

    const renderTkt = () => {
      const list = load(K_TICKETS);
      if (!list.length) {
        $("tkt-table").innerHTML = '<div style="opacity:.7;font-size:.82rem;padding:8px;">لا توجد طعون أو مواعيد مسجّلة بعد.</div>';
        return;
      }
      $("tkt-table").innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.8rem;"><thead><tr style="text-align:right;opacity:.8;">
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الرقم</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">صاحب الطلب</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الفئة</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الملخص</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الحالة</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">حذف</th>
      </tr></thead><tbody>${list.map((x) => `<tr>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);white-space:nowrap;">${esc(x.id)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.person)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.cat)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.subj)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.status)}</td>
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);"><button type="button" data-del-tkt="${esc(x.id)}" style="padding:3px 8px;font-size:.72rem;">×</button></td>
      </tr>`).join("")}</tbody></table>`;
      $("tkt-table").querySelectorAll("[data-del-tkt]").forEach((b) => b.addEventListener("click", () => {
        save(K_TICKETS, load(K_TICKETS).filter((x) => x.id !== b.dataset.delTkt));
        renderTkt();
      }));
    };

    const open = () => { modal.style.display = "flex"; renderEtu(); renderGrh(); renderAuth(); renderTkt(); };
    const close = () => { modal.style.display = "none"; };
    fab.addEventListener("click", open);
    $("erp-close").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    modal.querySelectorAll("[data-erp-tab]").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.erpTab)));

    $("etu-add").addEventListener("click", () => {
      const name = $("etu-name").value.trim();
      if (!name) return;
      const list = load(K_TRAINEES);
      const id = "TR-2027-" + String(list.length + 1).padStart(3, "0");
      list.unshift({ id, name, spec: $("etu-spec").value.trim() || "—", inst: $("etu-inst").value || "—", cc: $("etu-cc").value, ex: $("etu-ex").value, state: $("etu-state").value });
      save(K_TRAINEES, list);
      $("etu-name").value = ""; $("etu-cc").value = ""; $("etu-ex").value = "";
      renderEtu();
    });
    $("etu-search").addEventListener("input", renderEtu);
    $("etu-csv").addEventListener("click", () => {
      exportCsv("مداولات_المتربصين_تيارت.csv", ["الرقم", "المتربص", "التخصص", "المؤسسة", "CC", "الامتحان", "المعدل", "القرار", "الحالة"],
        load(K_TRAINEES).map((x) => { const d = decide(x.cc, x.ex); return [x.id, x.name, x.spec, x.inst, x.cc, x.ex, d.avg ?? "", d.status, x.state]; }));
    });

    $("grh-add").addEventListener("click", () => {
      const name = $("grh-name").value.trim();
      if (!name) return;
      const list = load(K_HR);
      list.unshift({ id: "hr_" + Date.now(), name, role: $("grh-role").value.trim() || "—", type: $("grh-type").value, hours: $("grh-hours").value || "0", note: $("grh-note").value.trim() });
      save(K_HR, list);
      $("grh-name").value = ""; $("grh-hours").value = ""; $("grh-note").value = "";
      renderGrh();
    });
    $("grh-csv").addEventListener("click", () => {
      exportCsv("الموارد_البشرية_تيارت.csv", ["الاسم", "الصفة", "الوضعية", "ساعات إضافية", "ملاحظة"],
        load(K_HR).map((x) => [x.name, x.role, x.type, x.hours, x.note]));
    });

    $("auth-issue").addEventListener("click", async () => {
      const holder = $("auth-holder").value.trim();
      const type = $("auth-type").value.trim() || "شهادة تسجيل";
      const spec = $("auth-spec").value.trim() || "—";
      if (!holder) return;
      const date = new Date().toISOString().slice(0, 10);
      const hash = await sha256Hex(`${holder}|${type}|${spec}|${date}|TIARET-OS-V172`);
      const list = load(K_CERTS);
      list.unshift({ holder, type, spec, date, hash });
      save(K_CERTS, list);
      $("auth-result").textContent = "✅ أُصدرت بصمة التحقق: " + hash;
      renderAuth();
    });
    $("auth-verify-btn").addEventListener("click", () => {
      const q = ($("auth-verify-input").value || "").trim().toUpperCase();
      const found = load(K_CERTS).find((x) => x.hash === q || (q.length >= 12 && x.hash.startsWith(q)));
      $("auth-result").textContent = found
        ? `✅ وثيقة صحيحة ومطابقة محلياً: ${found.holder} — ${found.type} (${found.date})`
        : "❌ لم يُعثر على مطابقة لهذه البصمة في السجل المحلي.";
    });

    $("tkt-add").addEventListener("click", () => {
      const person = $("tkt-person").value.trim();
      if (!person) return;
      const list = load(K_TICKETS);
      list.unshift({ id: "TK-" + String(list.length + 1).padStart(3, "0"), person, cat: $("tkt-cat").value, subj: $("tkt-subj").value.trim() || "—", status: $("tkt-status").value });
      save(K_TICKETS, list);
      $("tkt-person").value = ""; $("tkt-subj").value = "";
      renderTkt();
    });

    document.addEventListener("keydown", (e) => {
      if (e.altKey && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        if (modal.style.display === "flex") close(); else open();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", buildUI);
  } else {
    buildUI();
  }
})();
