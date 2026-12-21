/* VocTech V99.4 Ops Suite — تعلمنا من كلود_v86 ودمجناه بهوية Obsidian Gold
   صندوق الأعطال الأسود • تتبع يومي وتوقع خطي • تذكير النسخ الاحتياطي (7 أيام)
   صحة التخزين وتدقيق الصلاحيات • زر تثبيت PWA • تقرير تشخيص JSON */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = v => Math.max(0, Number(v) || 0);
  const safe = fn => { try { return fn(); } catch (e) { recError("addon", e.message); } };
  const S = () => (typeof state !== "undefined" && state) || { staff: [], institutions: [], users: [] };
  const isAdmin = () => typeof currentUser !== "undefined" && currentUser && currentUser.role === "admin";
  const isPortal = () => /[?&]portal=/.test(window.location.search || "");
  const LS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); return true; } catch { return false; } };

  // 1. Black-Box Error Recorder (last 50 entries)
  const EK = "v99_4_errors";
  function recError(type, msg) {
    const a = LS(EK, []);
    a.push({ t: new Date().toISOString(), type, msg: String(msg).slice(0, 300) });
    put(EK, a.slice(-50));
  }
  window.addEventListener("error", e => recError("error", `${e.message} @${String(e.filename || "").split("/").pop()}:${e.lineno}`));
  window.addEventListener("unhandledrejection", e => recError("promise", e.reason?.message || e.reason));

  // 2. Track last backup date
  ["exportBackupJSON", "exportEncryptedBackup"].forEach(n => {
    const o = window[n];
    if (typeof o === "function") {
      window[n] = function () { put("v99_4_last_backup", String(Date.now())); return o.apply(this, arguments); };
    }
  });
  const backupDays = () => {
    const b = Number(localStorage.getItem("v99_4_last_backup") || localStorage.getItem("v86_backup") || 0);
    return b ? Math.floor((Date.now() - b) / 864e5) : null;
  };

  // 3. PWA Install Prompt
  let deferredInstall = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; });

  // 4. Real Daily Trend Tracker + Honest Linear Regression Forecast
  const TK = "v99_4_trend";
  function trackDaily() {
    const st = S().staff || [];
    if (!st.length) return;
    const cur = {
      d: new Date().toISOString().slice(0, 10),
      req: st.reduce((a, x) => a + num(x.requiredHours ?? x.required_h ?? x.req), 0),
      done: st.reduce((a, x) => a + num(x.completedHours ?? x.completed_h ?? x.done), 0),
      n: st.length
    };
    const t = LS(TK, []);
    if (t.length && t[t.length - 1].d === cur.d) t[t.length - 1] = cur;
    else t.push(cur);
    put(TK, t.slice(-120));
  }

  function linearForecast() {
    const t = LS(TK, []);
    const last = t[t.length - 1];
    if (!last || !last.req) return "لا توجد بيانات ساعات كافية للتوقع الخطي بعد.";
    if (last.done >= last.req) return "اكتمل الهدف: الساعات المنجزة تغطي الساعات المطلوبة.";
    if (t.length < 3) return `يحتاج التوقع الخطي إلى 3 أيام قياس على الأقل (المسجّل حالياً: ${t.length}/3).`;
    const t0 = new Date(t[0].d).getTime();
    const xs = t.map(r => (new Date(r.d).getTime() - t0) / 864e5);
    const ys = t.map(r => r.done);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    const sxy = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0);
    const sl = sxx ? sxy / sxx : 0;
    if (sl <= 0) return "وتيرة الإنجاز متوقفة أو متراجعة — لا يمكن توقّع تاريخ الاكتمال.";
    const eta = new Date(Date.now() + ((last.req - last.done) / sl) * 864e5).toLocaleDateString("ar-DZ");
    return `بالوتيرة الحالية (${sl.toFixed(1)} ساعة/يوم) يُتوقع الاكتمال نحو ${eta} (تقدير من ${t.length} قياساً).`;
  }

  // Obsidian Gold styles
  const st = document.createElement("style");
  st.textContent = `
    .v994-card{border:1px solid rgba(229,184,105,.38);background:linear-gradient(180deg,rgba(14,22,38,.94),rgba(7,12,22,.96));border-radius:16px;padding:13px 15px;margin-bottom:12px;direction:rtl;color:#f1f5f9;box-shadow:0 10px 28px rgba(0,0,0,.28)}
    .v994-card h3{margin:0 0 6px;font-weight:800;font-size:13.5px;color:#f5d694;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .v994-row{font-size:12px;line-height:1.95;color:#cbd5e1}
    .v994-btn{background:rgba(229,184,105,.16);border:1px solid rgba(229,184,105,.5);color:#f5d694;border-radius:9px;padding:4px 10px;font:inherit;font-size:11px;font-weight:800;cursor:pointer;margin-inline-start:4px}
    .v994-btn:hover{background:rgba(229,184,105,.3)}
    .v994-bar{height:7px;background:#0f172a;border-radius:99px;overflow:hidden;margin:3px 0 7px}
    .v994-bar>i{display:block;height:100%;background:linear-gradient(90deg,#34d399,#e5b869)}
  `;
  document.head.appendChild(st);

  function renderDashCard() {
    if (isPortal()) return;
    const host = $("#tab-dashboard");
    if (!host) return;
    trackDaily();
    let c = $("#v994-dash");
    if (!c) { c = document.createElement("section"); c.id = "v994-dash"; c.className = "v994-card"; host.prepend(c); }
    const d = backupDays();
    const stale = d === null || d > 7;
    const errs = LS(EK, []).length;
    c.innerHTML = `
      <h3>
        <span>🧭 مؤشرات التشغيل والصحة · V99.4</span>
        <span style="font-size:10px;color:#94a3b8;font-weight:600">
          ${deferredInstall ? `<button type="button" class="v994-btn" id="v994-install">📲 تثبيت التطبيق</button>` : ""}
          <button type="button" class="v994-btn" onclick="window.v993OpenCommandPalette&&v993OpenCommandPalette()">⌘ بحث شامل</button>
        </span>
      </h3>
      <div class="v994-row">
        📈 ${esc(linearForecast())}<br>
        ${stale
          ? `<span style="color:#fb7185;font-weight:700">⚠ ${d === null ? "لم تُحفظ نسخة احتياطية من هذا الجهاز بعد" : `آخر نسخة احتياطية قبل ${d} يوماً`}</span> <button type="button" class="v994-btn" id="v994-bk">💾 احفظ نسخة الآن</button>`
          : `<span style="color:#34d399;font-weight:700">✅ آخر نسخة احتياطية قبل ${d} يوم</span>`}
        • 🐞 أعطال مسجّلة: <b style="color:${errs ? "#fbbf24" : "#34d399"}">${errs}</b>
      </div>
    `;
  }

  let lastHealth = 0;
  async function renderHealthCard() {
    if (isPortal()) return;
    const host = $("#tab-settings");
    if (!host) return;
    let c = $("#v994-health");
    if (!c) { c = document.createElement("section"); c.id = "v994-health"; c.className = "v994-card"; host.prepend(c); }

    let used = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      used += k.length + (localStorage.getItem(k) || "").length;
    }
    const pct = Math.min(100, Math.round((used / 5e6) * 100));
    const errs = LS(EK, []);
    const d = backupDays();
    const est = await (navigator.storage?.estimate?.() || Promise.resolve(null)).catch(() => null);
    const sw = navigator.serviceWorker?.controller ? "مفعّل (يعمل دون اتصال)" : "غير مفعّل";

    const users = S().users || [];
    const admins = users.filter(u => u.role === "admin" && u.active !== false);
    const flags = [];
    if (admins.length > 2) flags.push(`${admins.length} مديرين نشطين — يُفضّل تقليصهم`);
    users.forEach(u => {
      if (u.active === false) return;
      if (u.role === "staff" && !u.instScope) flags.push(`${u.username}: صفة staff بدون نطاق مؤسسة`);
      if (u.password) flags.push(`${u.username}: يوجد حقل password محلياً — غيّر كلمة المرور`);
    });

    c.innerHTML = `
      <h3><span>🩺 صحة النظام وتدقيق الصلاحيات · V99.4</span></h3>
      <div class="v994-row">
        💽 التخزين المحلي: <b>${pct}%</b> من ~5MB ${pct > 80 ? '<span style="color:#fb7185">— قارب الامتلاء</span>' : ""}
        <div class="v994-bar"><i style="width:${pct}%"></i></div>
        ${est?.quota ? `🗄 مساحة المتصفح: ${(est.usage / 1048576).toFixed(1)} من ${(est.quota / 1048576).toFixed(0)} MB<br>` : ""}
        📶 الاتصال: ${navigator.onLine ? '<span style="color:#34d399">متصل</span>' : '<span style="color:#fb7185">دون اتصال</span>'} • 🛰 الخدمة المحلية: ${esc(sw)}<br>
        💾 آخر نسخة احتياطية: ${d === null ? '<span style="color:#fb7185">لا توجد</span>' : `قبل ${d} يوم`} • 🐞 الأعطال المسجّلة: <b>${errs.length}</b><br>
        ${isAdmin() ? `🛡️ الصلاحيات: ${users.length} مستخدم • ${admins.length} مدير نشط<br>${flags.length ? '<span style="color:#fb7185">⚠ ' + flags.map(esc).join("<br>⚠ ") + "</span>" : '<span style="color:#34d399">✅ لا توجد ملاحظات أمنية على الصلاحيات</span>'}<br>` : ""}
        <div style="margin-top:6px">
          <button type="button" class="v994-btn" id="v994-diag">⬇ تنزيل تقرير التشخيص</button>
          ${errs.length ? `<button type="button" class="v994-btn" id="v994-clr">مسح سجل الأعطال</button>` : ""}
        </div>
      </div>
    `;
  }

  window.openV994HealthModal = () => {
    const errs = LS(EK, []);
    const d = backupDays();
    const diag = {
      version: "V99.4",
      time: new Date().toISOString(),
      online: navigator.onLine,
      trendDays: LS(TK, []).length,
      backupDaysAgo: d,
      errorsCount: errs.length,
      lastErrors: errs.slice(-5)
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(diag, null, 2)], { type: "application/json" }));
    a.download = "voctech-tiaret-diagnostic-v99-4.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  document.addEventListener("click", e => {
    const id = e.target.id;
    if (id === "v994-bk") {
      const f = typeof window.exportEncryptedBackup === "function" ? window.exportEncryptedBackup : (typeof window.exportBackupJSON === "function" ? window.exportBackupJSON : null);
      if (f) safe(f);
    } else if (id === "v994-diag") {
      window.openV994HealthModal();
    } else if (id === "v994-clr") {
      put(EK, []); safe(renderHealthCard);
    } else if (id === "v994-install" && deferredInstall) {
      deferredInstall.prompt();
      deferredInstall = null;
      safe(renderDashCard);
    }
  });

  const refresh = () => {
    safe(renderDashCard);
    const now = Date.now();
    if (now - lastHealth > 3500) { lastHealth = now; safe(renderHealthCard); }
  };

  if (typeof window.renderAll === "function") {
    const o = window.renderAll;
    window.renderAll = function () { const r = o.apply(this, arguments); refresh(); return r; };
  }
  if (typeof window.switchTab === "function") {
    const o = window.switchTab;
    window.switchTab = function (t) {
      const r = o.apply(this, arguments);
      if (t === "settings") { lastHealth = 0; safe(renderHealthCard); }
      if (t === "dashboard") safe(renderDashCard);
      return r;
    };
  }
  setTimeout(refresh, 1300);
})();
