/* Gamma V88 — Temporary Expiring Portal Links (2h/3h/custom) with Revoke & Rotate */
(() => {
  "use strict";

  const LOCAL_KEY = "voctech_v88_temp_tokens";
  const BASE_URL = (typeof location !== "undefined" && location.origin && location.origin !== "null")
    ? (location.origin + location.pathname)
    : "https://app14khaled-cloud.github.io/voctech-tiaret1/";

  const FULL_RULES = `rules_version = '2';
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
    match /portal_tokens/{tokId} {
      allow get: if true;
      allow list, write: if request.auth != null && request.auth.token.email == 'app14khaled@gmail.com';
    }
    match /gamma_knowledge_base/{docId} {
      allow read, write: if request.auth != null && request.auth.token.email == 'app14khaled@gmail.com';
    }
  }
}`;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

  function getDb() {
    try {
      if (typeof firebase !== "undefined" && firebase.firestore) {
        if (!firebase.apps.length && typeof FIREBASE_CONFIG !== "undefined") firebase.initializeApp(FIREBASE_CONFIG);
        return firebase.firestore();
      }
    } catch (_) {}
    return null;
  }

  function loadMap() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}"); } catch (_) { return {}; }
  }
  function saveMap(m) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(m || {})); } catch (_) {}
  }

  function genSecureToken() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = new Uint8Array(10);
    if (window.crypto && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    let body = "";
    for (let i = 0; i < bytes.length; i++) body += alphabet[bytes[i] % alphabet.length];
    return `TOK-${body.slice(0, 5)}-${body.slice(5)}`;
  }

  function fmtRemaining(ms) {
    if (ms <= 0) return "منتهي الصلاحية";
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }

  function getInstitutions() {
    const list = (typeof state !== "undefined" && Array.isArray(state.institutions)) ? state.institutions : [];
    return list.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"));
  }

  // Create a new temporary expiring link for an institution
  window.v88CreateTempLink = async (instId, durationHours) => {
    const st = document.getElementById("v88-status");
    const insts = getInstitutions();
    const inst = insts.find(i => String(i.id) === String(instId)) || insts[0];
    if (!inst) { if (st) st.textContent = "⚠️ لا توجد مؤسسة محددة."; return; }

    const hours = Math.max(1, Math.min(72, Number(durationHours || 3)));
    const now = Date.now();
    const token = genSecureToken();
    const rec = {
      token,
      instId: String(inst.id),
      instName: String(inst.name || inst.code || ""),
      createdAt: now,
      expiresAt: now + hours * 3600 * 1000,
      durationHours: hours,
      active: true
    };

    const map = loadMap();
    map[token] = rec;
    saveMap(map);

    inst.token = token;
    if (typeof saveState === "function") saveState();

    const db = getDb();
    let cloudSaved = false;
    if (db) {
      try {
        await db.collection("portal_tokens").doc(token).set(rec);
        cloudSaved = true;
      } catch (err) {
        console.warn("[V88 Create Token]", err);
      }
    }

    const link = `${BASE_URL}?portal=${encodeURIComponent(token)}`;
    if (st) {
      st.innerHTML = cloudSaved
        ? `✅ تم إنشاء رابط مؤقت صالح لمدة <b>${hours} ساعات</b> لـ «${esc(inst.name)}» وحُفظ في السحابة.<br><span dir="ltr" class="text-sky-200 select-all">${esc(link)}</span>`
        : `⚠️ أُنشئ الرابط محلياً فقط (أضف قاعدة <code>portal_tokens</code> في Firestore ثم أعد الضغط ليعمل على هواتف المدراء).<br><span dir="ltr" class="text-sky-200 select-all">${esc(link)}</span>`;
    }
    window.v88RenderLinksList();
  };

  // Delete / revoke a temporary link immediately
  window.v88RevokeLink = async (token) => {
    const st = document.getElementById("v88-status");
    const map = loadMap();
    const rec = map[token];
    if (rec) { rec.active = false; delete map[token]; saveMap(map); }

    const insts = getInstitutions();
    const inst = insts.find(i => i.token === token);
    if (inst) { inst.token = ""; if (typeof saveState === "function") saveState(); }

    const db = getDb();
    let cloudDeleted = false;
    if (db) {
      try {
        await db.collection("portal_tokens").doc(token).delete();
        cloudDeleted = true;
      } catch (_) {}
    }

    if (st) {
      st.textContent = cloudDeleted
        ? `🗑️ تم حذف وإلغاء الرابط (${token}) من السحابة فوراً — لم يعد صالحاً لأي مستخدم.`
        : `🗑️ تم حذف الرابط محلياً (${token}). تأكد من نشر قاعدة portal_tokens في Firestore لإلغائه سحابياً.`;
    }
    window.v88RenderLinksList();
  };

  // Rotate / change a link: revoke old token immediately & issue a fresh temporary link
  window.v88RotateLink = async (oldToken, instId, durationHours) => {
    await window.v88RevokeLink(oldToken);
    await window.v88CreateTempLink(instId, durationHours || 3);
  };

  window.v88CopyText = async (txt, btn) => {
    try {
      await navigator.clipboard.writeText(txt);
      if (btn) { const prev = btn.textContent; btn.textContent = "✓ نُسخ"; setTimeout(() => btn.textContent = prev, 1400); }
    } catch (_) {
      window.prompt("انسخ الرابط المؤقت:", txt);
    }
  };

  window.v88RenderLinksList = () => {
    const box = document.getElementById("v88-links-list");
    if (!box) return;
    const map = loadMap();
    const now = Date.now();
    const items = Object.values(map).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (!items.length) {
      box.innerHTML = `<div class="rounded-xl bg-[#0c1322] border border-white/10 p-3 text-center text-slate-300">لا توجد روابط مؤقتة منشأة بعد — اختر المؤسسة والمدة ثم اضغط «إنشاء رابط مؤقت جديد».</div>`;
      return;
    }
    box.innerHTML = items.map(it => {
      const rem = (it.expiresAt || 0) - now;
      const expired = rem <= 0 || it.active === false;
      const link = `${BASE_URL}?portal=${encodeURIComponent(it.token)}`;
      const wa = `https://wa.me/?text=${encodeURIComponent(`رابط مؤقت (صالح لمدة ${it.durationHours || 3} ساعات) لإدخال بيانات الأساتذة - ${it.instName}:\n${link}`)}`;
      return `
        <div class="rounded-2xl bg-[#0c1322] border ${expired ? "border-rose-400/35 opacity-80" : "border-[#e5b869]/35"} p-3 space-y-2">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div class="text-xs font-extrabold text-white">${esc(it.instName || "مؤسسة")}</div>
              <div class="text-[10px] text-slate-300 font-mono" dir="ltr">${esc(it.token)}</div>
            </div>
            <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${expired ? "bg-rose-500/20 text-rose-200 border border-rose-400/40" : "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"}">
              ${expired ? "⛔ منتهي" : `⏳ ${fmtRemaining(rem)}`}
            </span>
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${expired ? "" : `<button type="button" onclick="v88CopyText('${esc(link)}', this)" class="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-100 text-[10.5px] font-bold">📋 نسخ الرابط</button>`}
            ${expired ? "" : `<a href="${wa}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-100 text-[10.5px] font-bold">📲 واتساب</a>`}
            <button type="button" onclick="v88RotateLink('${esc(it.token)}','${esc(it.instId)}',${Number(it.durationHours || 3)})" class="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/45 text-amber-100 text-[10.5px] font-bold">🔄 تغيير الرابط</button>
            <button type="button" onclick="v88RevokeLink('${esc(it.token)}')" class="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/45 text-rose-100 text-[10.5px] font-bold">🗑️ حذف وإلغاء</button>
          </div>
        </div>
      `;
    }).join("");
  };

  window.openV88TempLinksModal = async () => {
    let m = document.getElementById("v88-links-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v88-links-modal";
      m.className = "fixed inset-0 z-[10150] bg-[#04070d]/92 backdrop-blur-lg flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    const insts = getInstitutions();
    const opts = insts.map(i => `<option value="${esc(i.id)}">${esc(i.name || i.code)}</option>`).join("");
    m.innerHTML = `
      <div class="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#060911] border border-[#e5b869]/45 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <div class="text-base font-extrabold text-[#f5d694]">⏱️ إدارة الروابط المؤقتة للمؤسسات (V88)</div>
            <div class="text-[10.5px] text-slate-300">روابط صالحة لساعتين أو ثلاث ساعات مع حذف فوري وتغيير الرابط في أي وقت</div>
          </div>
          <button type="button" onclick="document.getElementById('v88-links-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>
        <div class="p-4 space-y-3 text-xs text-slate-100">
          <div class="rounded-2xl bg-[#0c1322] border border-white/10 p-3 grid sm:grid-cols-3 gap-2 items-end">
            <div class="sm:col-span-1">
              <label class="block text-[10.5px] text-slate-300 mb-1">المؤسسة</label>
              <select id="v88-inst-sel" class="w-full rounded-xl px-2.5 py-2 text-xs">${opts}</select>
            </div>
            <div>
              <label class="block text-[10.5px] text-slate-300 mb-1">مدة صلاحية الرابط</label>
              <select id="v88-dur-sel" class="w-full rounded-xl px-2.5 py-2 text-xs">
                <option value="1">ساعة واحدة (1h)</option>
                <option value="2">ساعتان (2h)</option>
                <option value="3" selected>3 ساعات (موصى به)</option>
                <option value="6">6 ساعات</option>
                <option value="24">24 ساعة</option>
              </select>
            </div>
            <button type="button" onclick="v88CreateTempLink(document.getElementById('v88-inst-sel').value, document.getElementById('v88-dur-sel').value)" class="px-3.5 py-2 rounded-xl bg-[#e5b869] text-[#060911] font-extrabold">✨ إنشاء رابط مؤقت جديد</button>
          </div>
          <div id="v88-status" class="text-[11px] text-amber-200 font-semibold leading-5"></div>
          <div id="v88-links-list" class="space-y-2 max-h-72 overflow-y-auto"></div>
          <details class="rounded-2xl bg-[#0c1322] border border-white/10 p-3 text-[10.5px]">
            <summary class="cursor-pointer font-bold text-[#f5d694]">🔐 قواعد Firestore الكاملة (تشمل portal_tokens لإلغاء الروابط سحابياً)</summary>
            <div class="mt-2 flex justify-end">
              <button type="button" onclick="v88CopyText(document.getElementById('v88-rules-ta').value, this)" class="px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-emerald-100 font-bold">📋 نسخ القواعد الكاملة</button>
            </div>
            <textarea id="v88-rules-ta" readonly dir="ltr" rows="12" class="mt-2 w-full rounded-xl bg-[#060911] border border-white/10 p-2 font-mono text-[10px] text-emerald-200">${FULL_RULES}</textarea>
          </details>
        </div>
      </div>
    `;
    m.classList.remove("hidden");

    // Sync active tokens from Firestore if admin is signed in
    const db = getDb();
    if (db) {
      try {
        const snap = await db.collection("portal_tokens").get();
        if (!snap.empty) {
          const map = loadMap();
          snap.docs.forEach(doc => { map[doc.id] = doc.data(); });
          saveMap(map);
        }
      } catch (_) {}
    }
    window.v88RenderLinksList();
  };

  // Live countdown ticker while modal is open
  setInterval(() => {
    const m = document.getElementById("v88-links-modal");
    if (m && !m.classList.contains("hidden")) window.v88RenderLinksList();
  }, 1000);

  // =========================================================================
  // DIRECTOR PORTAL ENFORCEMENT (?portal=TOK-xxxx)
  // =========================================================================
  function lockPortalScreen(reasonText) {
    const portalEl = document.getElementById("portal-screen");
    if (!portalEl) return;
    portalEl.innerHTML = `
      <div class="min-h-screen flex items-center justify-center p-4 bg-[#060911]" dir="rtl">
        <div class="max-w-md w-full rounded-3xl bg-[#0c1322] border border-rose-400/45 p-6 text-center space-y-3 shadow-2xl">
          <div class="text-4xl">⛔</div>
          <h2 class="text-lg font-extrabold text-rose-200">الرابط غير صالح أو منتهي الصلاحية</h2>
          <p class="text-xs text-slate-200 leading-6">${esc(reasonText || "انتهت صلاحية هذا الرابط المؤقت أو تم إلغاؤه من طرف الإدارة. يرجى طلب رابط مؤقت جديد.")}</p>
        </div>
      </div>
    `;
    portalEl.classList.remove("hidden");
    window.__v88PortalBlocked = true;
  }

  function showPortalCountdownBanner(expiresAt) {
    const portalEl = document.getElementById("portal-screen");
    if (!portalEl) return;
    let banner = document.getElementById("v88-portal-timer");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "v88-portal-timer";
      banner.className = "fixed top-3 left-1/2 -translate-x-1/2 z-[10160] px-4 py-1.5 rounded-full bg-[#0c1322]/95 border border-[#e5b869]/60 text-[#f5d694] text-xs font-extrabold shadow-xl";
      banner.setAttribute("dir", "rtl");
      document.body.appendChild(banner);
    }
    const tick = () => {
      const rem = expiresAt - Date.now();
      if (rem <= 0) {
        banner.remove();
        lockPortalScreen("انتهت المدة المحددة لهذا الرابط المؤقت تلقائياً.");
        clearInterval(iv);
        return;
      }
      banner.textContent = `⏳ رابط مؤقت صالح لمدة: ${fmtRemaining(rem)}`;
    };
    tick();
    const iv = setInterval(tick, 1000);
  }

  async function enforcePortalToken() {
    const tok = new URLSearchParams(location.search).get("portal");
    if (!tok) return;
    const cleanTok = tok.trim();

    let rec = null;
    const db = getDb();
    if (db) {
      try {
        const doc = await db.collection("portal_tokens").doc(cleanTok).get();
        if (doc.exists) {
          rec = doc.data();
        } else {
          // Only hard-block if Firestore explicitly confirmed doc does not exist
          lockPortalScreen("تم حذف هذا الرابط أو إلغاؤه من طرف الإدارة. يرجى طلب رابط مؤقت جديد.");
          return;
        }
      } catch (_) {
        // Fallback to local map if offline or rules not yet published
        const local = loadMap()[cleanTok];
        if (local) rec = local;
      }
    } else {
      rec = loadMap()[cleanTok] || null;
    }

    if (rec) {
      if (rec.active === false) {
        lockPortalScreen("تم إلغاء هذا الرابط من طرف الإدارة.");
        return;
      }
      if (rec.expiresAt && Date.now() > Number(rec.expiresAt)) {
        lockPortalScreen("انتهت صلاحية هذا الرابط المؤقت. يرجى طلب رابط جديد.");
        return;
      }
      if (rec.expiresAt) showPortalCountdownBanner(Number(rec.expiresAt));
    }
  }

  // Guard submit button against sending through a revoked/expired link
  function patchSubmitGuard() {
    const tok = new URLSearchParams(location.search).get("portal");
    if (!tok || typeof window.submitPortalTeacher !== "function" || window.__v88SubmitGuarded) return;
    window.__v88SubmitGuarded = true;
    const orig = window.submitPortalTeacher;
    window.submitPortalTeacher = async function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (window.__v88PortalBlocked) {
        lockPortalScreen("هذا الرابط منتهي أو مُلغى ولا يمكن الإرسال عبره.");
        return;
      }
      return orig(e);
    };
  }

  function hookBrain() {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v88BrainHooked) {
      window.__v88BrainHooked = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v88) {
          strip.dataset.v88 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('shield','openV88TempLinksModal')" class="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/55 text-[10.5px] text-rose-200 font-extrabold">⏱️ الروابط المؤقتة (V88)</button>`);
        }
      };
    }
  }

  setTimeout(() => {
    enforcePortalToken();
    patchSubmitGuard();
    hookBrain();
  }, 600);
})();
