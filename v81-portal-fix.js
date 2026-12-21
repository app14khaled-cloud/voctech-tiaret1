/* Gamma V81 — Institution Portal Save Fix & Live Inbox Diagnostic */
(() => {
  "use strict";
  const LOCAL_INBOX_KEY = "voctech_portal_local_inbox";
  let bc = null;
  try { bc = new BroadcastChannel("voctech_portal_sync"); } catch (_) {}

  function loadInbox() {
    try { return JSON.parse(localStorage.getItem(LOCAL_INBOX_KEY) || "[]"); } catch (_) { return []; }
  }
  function saveInbox(arr) {
    try { localStorage.setItem(LOCAL_INBOX_KEY, JSON.stringify((arr || []).slice(-200))); } catch (_) {}
  }

  function drainLocalInbox() {
    if (typeof portalToken !== "undefined" && portalToken) return 0;
    if (typeof state === "undefined" || !state || !Array.isArray(state.staff)) return 0;
    const inbox = loadInbox();
    if (!inbox.length) return 0;
    let added = 0;
    inbox.forEach(d => {
      if (!d || !d.name) return;
      const exists = state.staff.some(s =>
        String(s.name || "").trim() === String(d.name || "").trim() &&
        String(s.instId || "") === String(d.instId || "") &&
        Number(s.completedHours || 0) === Number(d.completedHours || 0)
      );
      if (exists) return;
      const inst = (state.institutions || []).find(i => i.token === d.token || i.id === d.instId);
      state.staff.push({
        id: typeof uid === "function" ? uid("st") : ("st_" + Date.now() + "_" + Math.random().toString(36).slice(2,6)),
        name: String(d.name).trim(),
        role: String(d.role || "أستاذ متخصص").trim(),
        specialty: String(d.specialty || "").trim(),
        instId: inst ? inst.id : (d.instId || ""),
        requiredHours: Number(d.requiredHours || 0),
        completedHours: Number(d.completedHours || 0)
      });
      if (typeof addLog === "function") {
        addLog(`استلام أستاذ من رابط المؤسسة (صندوق محلي - ${inst ? inst.name : d.token}): ${d.name}`);
      }
      added++;
    });
    saveInbox([]);
    if (added > 0) {
      if (typeof saveState === "function") saveState();
      if (typeof renderAll === "function") renderAll();
      if (typeof showToast === "function") showToast(`📥 تم استيراد وحفظ ${added} أستاذ من رابط المؤسسة!`);
    }
    return added;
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
      const inst = (typeof state !== "undefined" && state.institutions || []).find(i => i.token === portalToken);
      const payload = {
        token: portalToken,
        instId: inst ? inst.id : "",
        instName: inst ? inst.name : "",
        name, role, specialty, requiredHours, completedHours,
        createdAt: Date.now(),
        status: "pending"
      };

      let cloudOk = false;
      let cloudErrCode = "";
      try {
        if (typeof firebase !== "undefined" && firebase.firestore) {
          if (!firebase.apps.length && typeof FIREBASE_CONFIG !== "undefined") {
            firebase.initializeApp(FIREBASE_CONFIG);
          }
          await firebase.firestore().collection("portal_submissions").add(payload);
          cloudOk = true;
        }
      } catch (err) {
        cloudErrCode = (err && err.code) ? err.code : "network";
        console.warn("[V81 Portal Cloud Error]", err);
      }

      // If cloud failed (or offline / same-device test), save into local inbox so nothing is LOST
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
          msgBox.textContent = `⚠️ حُفظ الأستاذ «${name}» محلياً على هذا الجهاز لأن قواعد Firebase ترفض الكتابة من الرابط العام (permission-denied). راجع لوحة «تشخيص بوابة المؤسسات» داخل الإدارة لتحديث قواعد Firestore.`;
        } else {
          msgBox.className = "p-3 rounded-2xl text-xs font-bold text-center bg-amber-500/20 border border-amber-400/40 text-amber-200";
          msgBox.textContent = `⚠️ تعذّر الاتصال بالسحابة؛ حُفظ الأستاذ «${name}» مؤقتاً في الصندوق المحلي لهذا الجهاز.`;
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
    // بيانات الإدارة الأساسية — للمدير الموثّق فقط
    match /voctech_app/{docId} {
      allow read, write: if request.auth != null && request.auth.token.email == 'app14khaled@gmail.com';
    }
    // صندوق استقبال روابط المؤسسات (?portal=TOK-xxxx)
    match /portal_submissions/{subId} {
      // يُسمح للمؤسسة بالإرسال فقط (create) مع تحقق بسيط من الحقول
      allow create: if request.resource.data.name is string
                    && request.resource.data.token is string
                    && request.resource.data.name.size() > 1;
      // القراءة والحذف والتعديل للمدير فقط
      allow read, update, delete: if request.auth != null && request.auth.token.email == 'app14khaled@gmail.com';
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
      <div class="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#070b14] border border-[#e5b869]/45 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <div class="text-base font-extrabold text-[#e5b869]">📨 تشخيص وإصلاح بوابة المؤسسات (V81)</div>
            <div class="text-[10.5px] text-slate-400">حل مشكلة عدم حفظ البيانات القادمة من رابط ?portal=TOK-xxxx</div>
          </div>
          <button type="button" onclick="document.getElementById('v81-portal-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>
        <div class="p-4 space-y-3 text-xs text-slate-200">
          <div class="rounded-2xl bg-[#0e1627] border border-amber-400/35 p-3.5 leading-6 text-[11px]">
            <b>سبب المشكلة الرئيسي:</b> رابط المؤسسة يرسل البيانات إلى المجموعة السحابية <code dir="ltr">portal_submissions</code> دون تسجيل دخول، فإذا كانت قواعد الأمان في <b>Firebase Console → Firestore → Rules</b> لا تسمح بعملية <code dir="ltr">create</code> عليها، يرفض Firebase الحفظ بصمت (<code dir="ltr">permission-denied</code>).<br>
            في هذه النسخة (V81) أضفنا <b>صندوقاً محلياً احتياطياً</b> حتى لا تضيع أي بيانات عند التجربة على نفس الجهاز أو انقطاع الإنترنت، مع القواعد الجاهزة أدناه لتفعيل الاستقبال السحابي من هواتف المدراء الآخرين.
          </div>
          <div class="flex flex-wrap gap-2 items-center">
            <button type="button" onclick="v81DrainInboxNow()" class="px-3.5 py-1.5 rounded-xl bg-emerald-500/25 border border-emerald-400/45 text-emerald-100 font-bold">📥 سحب الصندوق المحلي الآن (${pendingLocal})</button>
            <button type="button" onclick="navigator.clipboard && navigator.clipboard.writeText(document.getElementById('v81-rules-box').value); this.textContent='✅ نُسخت قواعد Firebase'" class="px-3.5 py-1.5 rounded-xl bg-[#e5b869] text-[#070b14] font-extrabold">📋 نسخ قواعد Firestore الجاهزة</button>
          </div>
          <div id="v81-diag-status" class="text-[11px] text-amber-200"></div>
          <textarea id="v81-rules-box" rows="13" readonly dir="ltr" class="w-full rounded-2xl bg-[#0e1627] border border-white/15 p-3 text-[10.5px] font-mono text-emerald-200">${FIRESTORE_RULES_SNIPPET}</textarea>
          <div class="text-[11px] text-slate-400 leading-5">
            الخطوة الوحيدة المطلوبة في Firebase Console: افتح <b>Firestore Database ← Rules</b>، الصق القواعد أعلاه، ثم اضغط <b>Publish</b>. بعد ذلك أي أستاذ ترسله مؤسسة من هاتفها سيصل تلقائياً إلى لوحتك ويُحفَظ في السحابة.
          </div>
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
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('api','openV81PortalFixModal')" class="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-[#e5b869]/60 text-[10.5px] text-[#e5b869] font-extrabold">📨 تشخيص البوابة (V81)</button>`);
        }
      };
    }
  };

  setTimeout(() => {
    patchSubmit();
    drainLocalInbox();
    hookBrain();
  }, 550);
})();
