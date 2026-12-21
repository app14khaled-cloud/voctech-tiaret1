/* Gamma V81/V87 — Institution Portal Save Fix + Direct Cloud Pull from portal_submissions */
(() => {
  "use strict";
  const LOCAL_INBOX_KEY = "voctech_portal_local_inbox";
  let bc = null;
  let _v87Unsub = null;
  let _v87PullBusy = false;
  try { bc = new BroadcastChannel("voctech_portal_sync"); } catch (_) {}

  const normAr = s => String(s ?? "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .toLowerCase().trim();

  function loadInbox() {
    try { return JSON.parse(localStorage.getItem(LOCAL_INBOX_KEY) || "[]"); } catch (_) { return []; }
  }
  function saveInbox(arr) {
    try { localStorage.setItem(LOCAL_INBOX_KEY, JSON.stringify((arr || []).slice(-200))); } catch (_) {}
  }

  function getDb() {
    try {
      if (typeof firebase !== "undefined" && firebase.firestore) {
        if (!firebase.apps.length && typeof FIREBASE_CONFIG !== "undefined") {
          firebase.initializeApp(FIREBASE_CONFIG);
        }
        return firebase.firestore();
      }
    } catch (_) {}
    return null;
  }

  function matchInstitution(d) {
    const insts = (typeof state !== "undefined" && Array.isArray(state.institutions)) ? state.institutions : [];
    const tok = String(d.token || "").trim().toLowerCase();
    const id = String(d.instId || "").trim();
    const nm = normAr(d.instName || "");
    return insts.find(i => tok && String(i.token || "").trim().toLowerCase() === tok)
      || insts.find(i => id && String(i.id || "").trim() === id)
      || (nm ? insts.find(i => normAr(i.name || "") === nm) : null)
      || null;
  }

  function importRecordsIntoStaff(records, sourceLabel) {
    if (typeof portalToken !== "undefined" && portalToken) return { added: 0, skipped: 0, names: [] };
    if (typeof state === "undefined" || !state) return { added: 0, skipped: 0, names: [] };
    if (!Array.isArray(state.staff)) state.staff = [];
    let added = 0, skipped = 0;
    const names = [];
    records.forEach(d => {
      if (!d || !String(d.name || "").trim()) return;
      const cleanName = String(d.name).trim();
      const inst = matchInstitution(d);
      const targetInstId = inst ? inst.id : (d.instId || "");
      const reqH = Number(d.requiredHours || 0);
      const compH = Number(d.completedHours || 0);

      const exists = state.staff.some(s =>
        normAr(s.name) === normAr(cleanName) &&
        String(s.instId || "") === String(targetInstId) &&
        Number(s.completedHours || 0) === compH
      );
      if (exists) { skipped++; return; }

      state.staff.push({
        id: typeof uid === "function" ? uid("st") : ("st_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)),
        name: cleanName,
        role: String(d.role || "أستاذ متخصص").trim(),
        specialty: String(d.specialty || "").trim(),
        instId: targetInstId,
        requiredHours: reqH,
        completedHours: compH
      });
      if (typeof addLog === "function") {
        addLog(`استلام أستاذ من رابط المؤسسة (${sourceLabel} - ${inst ? inst.name : (d.instName || d.token || "عام")}): ${cleanName}`);
      }
      names.push(`${cleanName}${inst ? " (" + inst.name + ")" : ""}`);
      added++;
    });

    if (added > 0) {
      if (typeof saveState === "function") saveState();
      if (typeof renderAll === "function") renderAll();
    }
    return { added, skipped, names };
  }

  function drainLocalInbox() {
    if (typeof portalToken !== "undefined" && portalToken) return 0;
    const inbox = loadInbox();
    if (!inbox.length) return 0;
    const res = importRecordsIntoStaff(inbox, "صندوق محلي");
    saveInbox([]);
    if (res.added > 0 && typeof showToast === "function") {
      showToast(`📥 تم استيراد وحفظ ${res.added} أستاذ من الصندوق المحلي!`);
    }
    return res.added;
  }

  // DIRECT CLOUD PULL from Firestore portal_submissions (fixes V86/V85 silent miss!)
  window.v87PullCloudPortalSubmissions = async (showFeedback = true) => {
    if (typeof portalToken !== "undefined" && portalToken) return 0;
    if (_v87PullBusy) return 0;
    const st = document.getElementById("v81-diag-status");
    const listEl = document.getElementById("v87-imported-list");
    const db = getDb();
    if (!db) {
      if (st && showFeedback) st.textContent = "⚠️ تعذّر الاتصال بخدمة Firebase حالياً — تحقق من الإنترنت.";
      return 0;
    }

    _v87PullBusy = true;
    if (st && showFeedback) st.textContent = "⏳ جارٍ سحب الأساتذة من السحابة (portal_submissions)…";
    try {
      const snap = await db.collection("portal_submissions").get();
      if (snap.empty) {
        if (st && showFeedback) st.textContent = "ℹ️ لا توجد طلبات جديدة بانتظار السحب في السحابة (portal_submissions فارغة).";
        if (listEl) listEl.innerHTML = "";
        return 0;
      }

      const docs = snap.docs.map(doc => ({ ref: doc.ref, data: doc.data() || {} }));
      const res = importRecordsIntoStaff(docs.map(x => x.data), "سحابة portal_submissions");

      // Delete processed docs from portal_submissions ONLY after saving into state.staff
      let deleted = 0;
      for (const item of docs) {
        if (item.data && item.data.name) {
          try { await item.ref.delete(); deleted++; } catch (_) {}
        }
      }

      if (res.added > 0 && typeof showToast === "function") {
        showToast(`📥 تم استيراد وإضافة ${res.added} أستاذ من روابط المؤسسات إلى قائمتك!`);
      }
      if (st && showFeedback) {
        st.textContent = `✅ تم فحص ${docs.length} سجل سحابي: أُضيف ${res.added} أستاذ جديد${res.skipped ? `، وتم تجاوز ${res.skipped} مكرر` : ""}${deleted ? `، ونُظّف ${deleted} من صندوق الاستقبال.` : "."}`;
      }
      if (listEl && res.names.length) {
        listEl.innerHTML = res.names.map(n => `<li class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-100 text-[11px]">✓ ${n}</li>`).join("");
      }
      return res.added;
    } catch (err) {
      const code = (err && err.code) ? err.code : "";
      if (st && showFeedback) {
        if (code === "permission-denied") {
          st.textContent = "⚠️ تعذّرت القراءة من portal_submissions: يلزم تسجيل الدخول بحساب المدير (app14khaled@gmail.com) ونشر قواعد Firestore.";
        } else {
          st.textContent = "❌ خطأ أثناء سحب السجلات: " + (err && err.message ? err.message : err);
        }
      }
      return 0;
    } finally {
      _v87PullBusy = false;
    }
  };

  function startRealtimeListener() {
    if (typeof portalToken !== "undefined" && portalToken) return;
    if (_v87Unsub) return;
    const db = getDb();
    if (!db) return;
    try {
      _v87Unsub = db.collection("portal_submissions").onSnapshot((snap) => {
        if (!snap || snap.empty) return;
        window.v87PullCloudPortalSubmissions(false);
      }, (err) => {
        console.warn("[V87 Portal Listener]", err && err.code ? err.code : err);
      });
    } catch (_) {}
  }

  // Listen for instant same-device cross-tab portal submissions
  if (bc) {
    bc.onmessage = (ev) => {
      if (ev && ev.data && ev.data.type === "portal_submitted") {
        drainLocalInbox();
      }
    };
  }

  // Wrap submitPortalTeacher so it saves to Firestore AND falls back cleanly to local inbox
  const patchSubmit = () => {
    if (typeof window.submitPortalTeacher !== "function" || window.__v81SubmitPatched) return;
    window.__v81SubmitPatched = true;
    const origSubmit = window.submitPortalTeacher;
    window.submitPortalTeacher = async function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (typeof portalToken === "undefined" || !portalToken) return origSubmit(e);

      const btn = document.getElementById("pf-submit-btn");
      const msgBox = document.getElementById("portal-submit-msg");
      const name = (document.getElementById("pf-name")?.value || "").trim();
      const role = (document.getElementById("pf-role")?.value || "أستاذ متخصص").trim();
      const specialty = (document.getElementById("pf-specialty")?.value || "").trim();
      const requiredHours = Number(document.getElementById("pf-req")?.value || 0);
      const completedHours = Number(document.getElementById("pf-comp")?.value || 0);
      if (!name) return;

      if (btn) { btn.disabled = true; btn.textContent = "جارٍ الحفظ والإرسال..."; }
      const inst = (typeof state !== "undefined" && state.institutions || [])
        .find(i => String(i.token || "").trim().toLowerCase() === String(portalToken || "").trim().toLowerCase());
      const payload = {
        token: String(portalToken).trim(),
        instId: inst ? inst.id : "",
        instName: inst ? inst.name : "",
        name, role, specialty, requiredHours, completedHours,
        createdAt: Date.now(),
        status: "pending"
      };

      let cloudOk = false;
      let cloudErrCode = "";
      try {
        const db = getDb();
        if (db) {
          await db.collection("portal_submissions").add(payload);
          cloudOk = true;
        }
      } catch (err) {
        cloudErrCode = (err && err.code) ? err.code : "network";
        console.warn("[V87 Portal Cloud Error]", err);
      }

      if (!cloudOk) {
        const inbox = loadInbox();
        inbox.push(payload);
        saveInbox(inbox);
        if (bc) bc.postMessage({ type: "portal_submitted", token: portalToken });
      }

      try {
        if (typeof _portalSentItems !== "undefined" && Array.isArray(_portalSentItems)) {
          _portalSentItems.unshift(payload);
        }
        if (typeof renderPortalSentList === "function") renderPortalSentList();
      } catch (_) {}

      if (msgBox) {
        if (cloudOk) {
          msgBox.className = "p-3 rounded-2xl text-xs font-bold text-center bg-emerald-500/20 border border-emerald-400/40 text-emerald-200";
          msgBox.textContent = `✅ تم إرسال وحفظ الأستاذ «${name}» في السحابة للإدارة بنجاح.`;
        } else if (cloudErrCode === "permission-denied") {
          msgBox.className = "p-3 rounded-2xl text-xs font-bold text-center bg-amber-500/20 border border-amber-400/40 text-amber-200";
          msgBox.textContent = `⚠️ حُفظ الأستاذ «${name}» محلياً لأن قواعد Firebase رفضت الإرسال (permission-denied).`;
        } else {
          msgBox.className = "p-3 rounded-2xl text-xs font-bold text-center bg-amber-500/20 border border-amber-400/40 text-amber-200";
          msgBox.textContent = `⚠️ تعذّر الاتصال بالسحابة؛ حُفظ الأستاذ «${name}» مؤقتاً في الصندوق المحلي.`;
        }
        msgBox.classList.remove("hidden");
      }

      const pfName = document.getElementById("pf-name");
      const pfSpec = document.getElementById("pf-specialty");
      const pfComp = document.getElementById("pf-comp");
      if (pfName) pfName.value = "";
      if (pfSpec) pfSpec.value = "";
      if (pfComp) pfComp.value = "0";
      if (btn) { btn.disabled = false; btn.textContent = "إرسال بيانات الأستاذ للإدارة"; }
    };
  };

  window.v81DrainInboxNow = () => {
    const n = drainLocalInbox();
    const st = document.getElementById("v81-diag-status");
    if (st) st.textContent = n > 0 ? `✅ تم سحب وحفظ ${n} سجل من الصندوق المحلي.` : "ℹ️ الصندوق المحلي فارغ حالياً.";
  };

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

  window.openV81PortalFixModal = () => {
    let m = document.getElementById("v81-portal-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v81-portal-modal";
      m.className = "fixed inset-0 z-[10110] bg-[#04070d]/92 backdrop-blur-lg flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    const pendingLocal = loadInbox().length;
    m.innerHTML = `
      <div class="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#060911] border border-[#e5b869]/45 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <div class="text-base font-extrabold text-[#f5d694]">📨 صندوق استقبال روابط المؤسسات (V87)</div>
            <div class="text-[10.5px] text-slate-300">سحب الأساتذة المرسَلين من السحابة (portal_submissions) فوراً إلى قائمة الموظفين</div>
          </div>
          <button type="button" onclick="document.getElementById('v81-portal-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>
        <div class="p-4 space-y-3 text-xs text-slate-100">
          <div class="flex flex-wrap gap-2 items-center">
            <button type="button" onclick="v87PullCloudPortalSubmissions(true)" class="px-4 py-2 rounded-xl bg-[#e5b869] text-[#060911] font-extrabold">☁️ سحب الأساتذة من السحابة الآن</button>
            <button type="button" onclick="v81DrainInboxNow()" class="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-100 font-bold">📥 سحب الصندوق المحلي (${pendingLocal})</button>
            <button type="button" onclick="navigator.clipboard && navigator.clipboard.writeText(document.getElementById('v81-rules-box').value); this.textContent='✅ تم النسخ'" class="px-3.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400/45 text-sky-100 font-bold">📋 نسخ القواعد</button>
          </div>
          <div id="v81-diag-status" class="text-[11px] text-amber-200 font-semibold"></div>
          <ul id="v87-imported-list" class="space-y-1.5"></ul>
          <textarea id="v81-rules-box" rows="11" readonly dir="ltr" class="w-full rounded-2xl bg-[#0c1322] border border-white/15 p-3 text-[10.5px] font-mono text-emerald-200">${FIRESTORE_RULES_SNIPPET}</textarea>
        </div>
      </div>
    `;
    m.classList.remove("hidden");
  };

  const hookBrain = () => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v81BrainHooked) {
      window.__v81BrainHooked = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v81) {
          strip.dataset.v81 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('api','openV81PortalFixModal')" class="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-[10.5px] text-emerald-200 font-extrabold">📨 سحب أساتذة البوابة (V87)</button>`);
        }
      };
    }
  };

  // Auto-pull the instant Firebase Auth confirms the admin session!
  function watchAdminAuth() {
    try {
      if (typeof firebase === "undefined" || !firebase.auth) return;
      if (!firebase.apps.length && typeof FIREBASE_CONFIG !== "undefined") {
        firebase.initializeApp(FIREBASE_CONFIG);
      }
      firebase.auth().onAuthStateChanged((user) => {
        if (user && user.email && user.email.toLowerCase() === "app14khaled@gmail.com") {
          setTimeout(() => {
            window.v87PullCloudPortalSubmissions(false);
            startRealtimeListener();
          }, 900);
        }
      });
    } catch (_) {}
  }

  setTimeout(() => {
    patchSubmit();
    drainLocalInbox();
    hookBrain();
    watchAdminAuth();
  }, 500);
})();
