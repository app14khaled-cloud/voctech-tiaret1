/* VOCTECH TIARET OS V173 — Global Institutional ERP Suite
   Inspired by: USA Workday/Banner (Budget & Finance) · Japan/RexoCampus (Asset & Inventory)
                Germany Dual VET / HISinOne & ISO/GDPR (RBAC & Audit Log) · China Smart Campus */
(function () {
  "use strict";

  const K_BUDGET = "tiaret_os_v173_budget_lines";
  const K_ASSETS = "tiaret_os_v173_assets_inventory";
  const K_ROLE = "tiaret_os_v173_active_role";
  const K_AUDIT = "tiaret_os_v173_erp_audit";

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch { return []; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const fmtDA = (n) => (Number(n) || 0).toLocaleString("fr-DZ") + " دج";

  const ROLES = {
    director: { label: "المدير (صلاحية كاملة)", perms: { offers: "R/W/X", letters: "R/W/X", etu: "R/W/X", grh: "R/W/X", finance: "R/W/X", assets: "R/W/X", laws: "R/X" } },
    finance_officer: { label: "المقتصد / المسؤول المالي", perms: { offers: "R", letters: "R/W", etu: "R", grh: "R", finance: "R/W/X", assets: "R/W/X", laws: "R" } },
    pedagogy: { label: "رئيس المصلحة البيداغوجية", perms: { offers: "R/W/X", letters: "R/W", etu: "R/W/X", grh: "R", finance: "—", assets: "R", laws: "R/X" } },
    storekeeper: { label: "أمين المخزن والعتاد", perms: { offers: "R", letters: "R", etu: "—", grh: "—", finance: "R", assets: "R/W/X", laws: "R" } },
    teacher: { label: "الأستاذ / المكوّن", perms: { offers: "R", letters: "—", etu: "R/W", grh: "—", finance: "—", assets: "R", laws: "R" } },
    viewer: { label: "قارئ / مراقب فقط", perms: { offers: "R", letters: "R", etu: "R", grh: "R", finance: "R", assets: "R", laws: "R" } }
  };

  function logAudit(action, detail) {
    const list = load(K_AUDIT);
    const role = localStorage.getItem(K_ROLE) || "director";
    list.unshift({ ts: new Date().toISOString().replace("T", " ").slice(0, 19), role: (ROLES[role] || ROLES.director).label, action, detail });
    save(K_AUDIT, list.slice(0, 120));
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
    if ($("global-erp-fab")) return;

    const fab = document.createElement("button");
    fab.id = "global-erp-fab";
    fab.type = "button";
    fab.title = "المالية والميزانية والعتاد والصلاحيات — V173 (Alt+G)";
    fab.textContent = "🌍 مالية+عتاد";
    fab.style.cssText = "position:fixed;bottom:16px;left:144px;z-index:9990;height:44px;padding:0 13px;border-radius:999px;border:1px solid rgba(251,191,36,.65);background:#0f172a;color:#fef3c7;font-size:.82rem;font-weight:700;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.45);";
    document.body.appendChild(fab);

    const modal = document.createElement("div");
    modal.id = "global-erp-modal";
    modal.style.cssText = "display:none;position:fixed;inset:0;z-index:9997;background:rgba(2,6,23,.85);align-items:center;justify-content:center;padding:10px;";

    const roleOpts = Object.entries(ROLES).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("");

    modal.innerHTML = `
      <div style="width:min(980px,96vw);max-height:92dvh;overflow-y:auto;background:#0f172a;color:#e2e8f0;border:1px solid rgba(251,191,36,.42);border-radius:14px;padding:16px;direction:rtl;font-family:inherit;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;font-size:1.05rem;">وحدة المالية والميزانية والعتاد والصلاحيات — V173</h3>
            <div style="font-size:.75rem;opacity:.75;margin-top:2px;">مستخلصة من أفضل ممارسات: الجزائر (PROGRES) · ألمانيا (Dual VET) · الولايات المتحدة (Workday) · اليابان والصين (Smart Campus)</div>
          </div>
          <button type="button" id="gerp-close" style="background:transparent;border:1px solid rgba(148,163,184,.4);color:#e2e8f0;border-radius:8px;padding:6px 12px;cursor:pointer;">إغلاق</button>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
          <button type="button" data-gtab="fin" style="padding:7px 12px;border-radius:8px;border:1px solid #fbbf24;background:rgba(251,191,36,.18);color:#e2e8f0;cursor:pointer;font-size:.82rem;">💰 الميزانية والمحاسبة</button>
          <button type="button" data-gtab="ast" style="padding:7px 12px;border-radius:8px;border:1px solid rgba(148,163,184,.35);background:transparent;color:#e2e8f0;cursor:pointer;font-size:.82rem;">🛠 العتاد والورشات والمخزون</button>
          <button type="button" data-gtab="rbac" style="padding:7px 12px;border-radius:8px;border:1px solid rgba(148,163,184,.35);background:transparent;color:#e2e8f0;cursor:pointer;font-size:.82rem;">🛡 الصلاحيات وسجل التدقيق</button>
          <button type="button" data-gtab="bench" style="padding:7px 12px;border-radius:8px;border:1px solid rgba(148,163,184,.35);background:transparent;color:#e2e8f0;cursor:pointer;font-size:.82rem;">🌍 المرجعية العالمية</button>
        </div>

        <div id="gerp-panel-fin">
          <div id="fin-kpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:10px;"></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px;">
            <select id="fin-chapter">
              <option value="تسيير وإدارة">باب: تسيير وإدارة</option>
              <option value="تجهيز ومعدات بيداغوجية">باب: تجهيز ومعدات بيداغوجية</option>
              <option value="صيانة وترميم الورشات">باب: صيانة وترميم الورشات</option>
              <option value="المنح والإطعام والإيواء">باب: المنح والإطعام والإيواء</option>
              <option value="التكوين المستمر والتمهين">باب: التكوين المستمر والتمهين</option>
            </select>
            <input id="fin-label" type="text" placeholder="البند / العملية المالية" />
            <input id="fin-alloc" type="number" min="0" step="100" placeholder="الاعتماد المخصص (دج)" />
            <input id="fin-committed" type="number" min="0" step="100" placeholder="المبلغ الملتزم به (دج)" />
            <input id="fin-paid" type="number" min="0" step="100" placeholder="المبلغ المدفوع (دج)" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <button type="button" id="fin-add" style="padding:7px 12px;border-radius:8px;border:1px solid #fbbf24;background:rgba(251,191,36,.18);color:#e2e8f0;cursor:pointer;">+ إضافة بند ميزانية</button>
            <button type="button" id="fin-csv" style="padding:7px 12px;border-radius:8px;border:1px solid #38bdf8;background:rgba(56,189,248,.16);color:#e2e8f0;cursor:pointer;">⬇ تصدير المحاسبة CSV</button>
          </div>
          <div id="fin-table" style="overflow-x:auto;"></div>
        </div>

        <div id="gerp-panel-ast" style="display:none;">
          <div id="ast-kpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:10px;"></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px;">
            <input id="ast-name" type="text" placeholder="اسم العتاد أو المادة" />
            <input id="ast-room" type="text" placeholder="الورشة / القاعة / المخزن" />
            <input id="ast-qty" type="number" min="0" placeholder="الكمية" />
            <input id="ast-min" type="number" min="0" placeholder="حد التنبيه (مخزون منخفض)" />
            <input id="ast-value" type="number" min="0" step="100" placeholder="القيمة التقديرية (دج)" />
            <select id="ast-cond">
              <option value="جديد">جديد</option>
              <option value="صالح">صالح</option>
              <option value="قيد الصيانة">قيد الصيانة</option>
              <option value="مُعطّل">مُعطّل</option>
              <option value="خارج الخدمة">خارج الخدمة</option>
            </select>
            <input id="ast-maint" type="date" title="موعد الصيانة الوقائية القادمة" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <button type="button" id="ast-add" style="padding:7px 12px;border-radius:8px;border:1px solid #34d399;background:rgba(52,211,153,.18);color:#e2e8f0;cursor:pointer;">+ تسجيل عتاد / جرد</button>
            <button type="button" id="ast-csv" style="padding:7px 12px;border-radius:8px;border:1px solid #38bdf8;background:rgba(56,189,248,.16);color:#e2e8f0;cursor:pointer;">⬇ تصدير الجرد CSV</button>
          </div>
          <div id="ast-table" style="overflow-x:auto;"></div>
        </div>

        <div id="gerp-panel-rbac" style="display:none;">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;">
            <label for="rbac-role" style="font-size:.85rem;">الدور النشط للتنظيم الداخلي:</label>
            <select id="rbac-role" style="min-width:220px;">${roleOpts}</select>
            <span style="font-size:.76rem;opacity:.78;">(تنظيم واجهة محلي — الفرض الأمني الفعلي بين عدة مستخدمين يتم عبر <code>firestore.rules</code> في Firebase)</span>
          </div>
          <div id="rbac-matrix" style="overflow-x:auto;margin-bottom:12px;"></div>
          <h4 style="margin:8px 0 6px;font-size:.9rem;">سجل التدقيق المحلي (آخر العمليات)</h4>
          <div id="rbac-audit" style="overflow-x:auto;max-height:220px;"></div>
        </div>

        <div id="gerp-panel-bench" style="display:none;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-size:.82rem;line-height:1.6;">
            <div style="padding:10px;border-radius:10px;background:rgba(30,41,59,.6);border:1px solid rgba(52,211,153,.3);">
              <b>🇩🇿 الجزائر — PROGRES</b><br/>توحيد بوابة المتمدرس (<code>WebETU</code>)، المداولات، الموارد البشرية (<code>WebGRH</code>)، توثيق الشهادات (<code>auth</code>)، وبوابة الطعون (<code>rdvdoleance</code>).
            </div>
            <div style="padding:10px;border-radius:10px;background:rgba(30,41,59,.6);border:1px solid rgba(56,189,248,.3);">
              <b>🇩🇪 ألمانيا — التكوين المزدوج وHISinOne</b><br/>ربط التكوين التطبيقي بسوق العمل، وضبط الصلاحيات الدقيقة (<code>RBAC</code>)، والامتثال لقواعد حماية البيانات والتدقيق.
            </div>
            <div style="padding:10px;border-radius:10px;background:rgba(30,41,59,.6);border:1px solid rgba(251,191,36,.3);">
              <b>🇺🇸 الولايات المتحدة — Workday / Banner</b><br/>تخطيط الميزانية (<code>Adaptive Planning</code>)، تتبّع الالتزام والتصفية والدفع في الزمن الحقيقي، ولوحات مؤشرات القرار (<code>KPIs</code>).
            </div>
            <div style="padding:10px;border-radius:10px;background:rgba(30,41,59,.6);border:1px solid rgba(167,139,250,.3);">
              <b>🇯🇵 اليابان و🇨🇳 الصين — الحرم الذكي</b><br/>جرد المخازن والعتاد، تنبيهات انخفاض المخزون، جدولة الصيانة الوقائية، وربط الأصول بالورشات والطلبات الداخلية.
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const switchTab = (name) => {
      ["fin", "ast", "rbac", "bench"].forEach((t) => { $("gerp-panel-" + t).style.display = t === name ? "block" : "none"; });
      modal.querySelectorAll("[data-gtab]").forEach((b) => {
        const active = b.dataset.gtab === name;
        b.style.borderColor = active ? "#fbbf24" : "rgba(148,163,184,.35)";
        b.style.background = active ? "rgba(251,191,36,.18)" : "transparent";
      });
    };

    const renderFin = () => {
      const list = load(K_BUDGET);
      const totAlloc = list.reduce((s, x) => s + (Number(x.alloc) || 0), 0);
      const totComm = list.reduce((s, x) => s + (Number(x.committed) || 0), 0);
      const totPaid = list.reduce((s, x) => s + (Number(x.paid) || 0), 0);
      const rem = totAlloc - totComm;
      const pct = totAlloc > 0 ? ((totComm / totAlloc) * 100).toFixed(1) : "0.0";
      $("fin-kpis").innerHTML = [
        ["الاعتمادات المخصصة", fmtDA(totAlloc), "#38bdf8"],
        ["المبالغ الملتزم بها", fmtDA(totComm), "#fbbf24"],
        ["المبالغ المدفوعة فعلاً", fmtDA(totPaid), "#34d399"],
        ["الرصيد المتبقي / نسبة الصرف", fmtDA(rem) + " (" + pct + "%)", rem < 0 ? "#f87171" : "#e2e8f0"]
      ].map(([k, v, c]) => `<div style="padding:8px 10px;border-radius:8px;background:rgba(30,41,59,.65);border:1px solid rgba(148,163,184,.22);"><div style="font-size:.72rem;opacity:.75;">${k}</div><div style="font-size:.9rem;font-weight:700;color:${c};margin-top:2px;">${v}</div></div>`).join("");

      if (!list.length) {
        $("fin-table").innerHTML = '<div style="opacity:.7;font-size:.82rem;padding:8px;">لا توجد بنود ميزانية مسجّلة بعد.</div>';
        return;
      }
      $("fin-table").innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.8rem;"><thead><tr style="text-align:right;opacity:.8;">
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الباب</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">البند</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">مخصّص</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">التزام</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">مدفوع</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">متبقي</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">حذف</th>
      </tr></thead><tbody>${list.map((x) => {
        const r = (Number(x.alloc) || 0) - (Number(x.committed) || 0);
        return `<tr>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.chapter)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.label)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${fmtDA(x.alloc)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${fmtDA(x.committed)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${fmtDA(x.paid)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);color:${r < 0 ? "#f87171" : "#34d399"};font-weight:700;">${fmtDA(r)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);"><button type="button" data-del-fin="${esc(x.id)}" style="padding:3px 8px;font-size:.72rem;">×</button></td>
        </tr>`;
      }).join("")}</tbody></table>`;
      $("fin-table").querySelectorAll("[data-del-fin]").forEach((b) => b.addEventListener("click", () => {
        save(K_BUDGET, load(K_BUDGET).filter((x) => x.id !== b.dataset.delFin));
        logAudit("حذف بند مالي", b.dataset.delFin);
        renderFin(); renderRbac();
      }));
    };

    const renderAst = () => {
      const list = load(K_ASSETS);
      const totVal = list.reduce((s, x) => s + (Number(x.value) || 0) * Math.max(1, Number(x.qty) || 1), 0);
      const lowStock = list.filter((x) => (Number(x.min) || 0) > 0 && (Number(x.qty) || 0) <= (Number(x.min) || 0)).length;
      const broken = list.filter((x) => x.cond === "مُعطّل" || x.cond === "قيد الصيانة").length;
      $("ast-kpis").innerHTML = [
        ["إجمالي أصناف الجرد", list.length, "#38bdf8"],
        ["القيمة التقديرية للعتاد", fmtDA(totVal), "#34d399"],
        ["تنبيه مخزون منخفض", lowStock, lowStock > 0 ? "#fbbf24" : "#94a3b8"],
        ["مُعطّل / قيد الصيانة", broken, broken > 0 ? "#f87171" : "#94a3b8"]
      ].map(([k, v, c]) => `<div style="padding:8px 10px;border-radius:8px;background:rgba(30,41,59,.65);border:1px solid rgba(148,163,184,.22);"><div style="font-size:.72rem;opacity:.75;">${k}</div><div style="font-size:.9rem;font-weight:700;color:${c};margin-top:2px;">${v}</div></div>`).join("");

      if (!list.length) {
        $("ast-table").innerHTML = '<div style="opacity:.7;font-size:.82rem;padding:8px;">لا توجد أصول أو عتاد مسجّل بعد.</div>';
        return;
      }
      const today = new Date().toISOString().slice(0, 10);
      $("ast-table").innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.8rem;"><thead><tr style="text-align:right;opacity:.8;">
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الرمز</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">العتاد</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">المكان</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الكمية</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الحالة</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">الصيانة</th>
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.3);">حذف</th>
      </tr></thead><tbody>${list.map((x) => {
        const isLow = (Number(x.min) || 0) > 0 && (Number(x.qty) || 0) <= (Number(x.min) || 0);
        const due = x.maint && x.maint <= today;
        return `<tr>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);white-space:nowrap;">${esc(x.id)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.name)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.room)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);color:${isLow ? "#fbbf24" : "#e2e8f0"};">${esc(x.qty)}${isLow ? " ⚠" : ""}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);">${esc(x.cond)}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);color:${due ? "#f87171" : "#94a3b8"};">${esc(x.maint || "—")}${due ? " ⏰" : ""}</td>
          <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);"><button type="button" data-del-ast="${esc(x.id)}" style="padding:3px 8px;font-size:.72rem;">×</button></td>
        </tr>`;
      }).join("")}</tbody></table>`;
      $("ast-table").querySelectorAll("[data-del-ast]").forEach((b) => b.addEventListener("click", () => {
        save(K_ASSETS, load(K_ASSETS).filter((x) => x.id !== b.dataset.delAst));
        logAudit("حذف عتاد", b.dataset.delAst);
        renderAst(); renderRbac();
      }));
    };

    const renderRbac = () => {
      const cur = localStorage.getItem(K_ROLE) || "director";
      if ($("rbac-role")) $("rbac-role").value = cur;
      const mods = [["offers", "العروض"], ["letters", "المراسلات"], ["etu", "المتربصون"], ["grh", "الموارد البشرية"], ["finance", "المالية"], ["assets", "العتاد"], ["laws", "القوانين"]];
      $("rbac-matrix").innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:.78rem;"><thead><tr style="text-align:right;opacity:.85;">
        <th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.35);">الدور</th>
        ${mods.map(([, label]) => `<th style="padding:6px;border-bottom:1px solid rgba(148,163,184,.35);">${label}</th>`).join("")}
      </tr></thead><tbody>${Object.entries(ROLES).map(([k, r]) => `<tr style="${k === cur ? "background:rgba(251,191,36,.12);" : ""}">
        <td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);font-weight:${k === cur ? "700" : "400"};">${esc(r.label)}</td>
        ${mods.map(([m]) => `<td style="padding:6px;border-bottom:1px solid rgba(148,163,184,.18);font-family:monospace;">${esc(r.perms[m])}</td>`).join("")}
      </tr>`).join("")}</tbody></table><div style="font-size:.72rem;opacity:.7;margin-top:4px;">الرموز: R = قراءة · W = إضافة/تعديل · X = تصدير</div>`;

      const logs = load(K_AUDIT);
      $("rbac-audit").innerHTML = logs.length
        ? `<table style="width:100%;border-collapse:collapse;font-size:.76rem;"><tbody>${logs.map((l) => `<tr>
            <td style="padding:5px;border-bottom:1px solid rgba(148,163,184,.15);white-space:nowrap;font-family:monospace;">${esc(l.ts)}</td>
            <td style="padding:5px;border-bottom:1px solid rgba(148,163,184,.15);">${esc(l.role)}</td>
            <td style="padding:5px;border-bottom:1px solid rgba(148,163,184,.15);"><b>${esc(l.action)}</b></td>
            <td style="padding:5px;border-bottom:1px solid rgba(148,163,184,.15);">${esc(l.detail)}</td>
          </tr>`).join("")}</tbody></table>`
        : '<div style="opacity:.7;font-size:.8rem;padding:6px;">لا توجد عمليات مسجّلة في سجل التدقيق بعد.</div>';
    };

    const open = () => { modal.style.display = "flex"; renderFin(); renderAst(); renderRbac(); };
    const close = () => { modal.style.display = "none"; };
    fab.addEventListener("click", open);
    $("gerp-close").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    modal.querySelectorAll("[data-gtab]").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.gtab)));

    $("fin-add").addEventListener("click", () => {
      const label = $("fin-label").value.trim();
      if (!label) return;
      const list = load(K_BUDGET);
      list.unshift({
        id: "FIN-" + Date.now().toString().slice(-5),
        chapter: $("fin-chapter").value,
        label,
        alloc: Number($("fin-alloc").value) || 0,
        committed: Number($("fin-committed").value) || 0,
        paid: Number($("fin-paid").value) || 0
      });
      save(K_BUDGET, list);
      logAudit("إضافة بند مالي", label);
      $("fin-label").value = ""; $("fin-alloc").value = ""; $("fin-committed").value = ""; $("fin-paid").value = "";
      renderFin(); renderRbac();
    });
    $("fin-csv").addEventListener("click", () => {
      exportCsv("الميزانية_والمحاسبة_تيارت.csv", ["الباب", "البند", "المخصص دج", "الملتزم به دج", "المدفوع دج", "المتبقي دج"],
        load(K_BUDGET).map((x) => [x.chapter, x.label, x.alloc, x.committed, x.paid, (Number(x.alloc) || 0) - (Number(x.committed) || 0)]));
    });

    $("ast-add").addEventListener("click", () => {
      const name = $("ast-name").value.trim();
      if (!name) return;
      const list = load(K_ASSETS);
      const id = "INV-14-" + String(list.length + 1).padStart(3, "0");
      list.unshift({
        id, name,
        room: $("ast-room").value.trim() || "—",
        qty: Number($("ast-qty").value) || 1,
        min: Number($("ast-min").value) || 0,
        value: Number($("ast-value").value) || 0,
        cond: $("ast-cond").value,
        maint: $("ast-maint").value || ""
      });
      save(K_ASSETS, list);
      logAudit("تسجيل عتاد", `${id} — ${name}`);
      $("ast-name").value = ""; $("ast-room").value = ""; $("ast-qty").value = ""; $("ast-value").value = "";
      renderAst(); renderRbac();
    });
    $("ast-csv").addEventListener("click", () => {
      exportCsv("جرد_العتاد_تيارت.csv", ["الرمز", "العتاد", "المكان", "الكمية", "حد التنبيه", "القيمة دج", "الحالة", "موعد الصيانة"],
        load(K_ASSETS).map((x) => [x.id, x.name, x.room, x.qty, x.min, x.value, x.cond, x.maint]));
    });

    $("rbac-role").addEventListener("change", (e) => {
      localStorage.setItem(K_ROLE, e.target.value);
      logAudit("تغيير الدور النشط", (ROLES[e.target.value] || ROLES.director).label);
      renderRbac();
    });

    document.addEventListener("keydown", (e) => {
      if (e.altKey && (e.key === "g" || e.key === "G")) {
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
