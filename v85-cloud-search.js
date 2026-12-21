/* Gamma V85 — Cloud Knowledge Store & Cloud-First Unified Search (Firestore) */
(() => {
  "use strict";
  const KB_CACHE_KEY = "voctech_v85_cloud_kb_cache";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const norm = s => (typeof v77NormalizeArabic === "function")
    ? v77NormalizeArabic(s)
    : String(s ?? "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase().trim();

  function getDb() {
    try {
      if (typeof firebase !== "undefined" && firebase.firestore) {
        if (!firebase.apps.length && typeof FIREBASE_CONFIG !== "undefined") firebase.initializeApp(FIREBASE_CONFIG);
        return firebase.firestore();
      }
    } catch (_) {}
    return null;
  }

  function gatherKnowledgeSnapshot() {
    const customSpecs = (() => { try { return JSON.parse(localStorage.getItem("voctech_v84_custom_specialties") || "[]"); } catch (_) { return []; } })();
    const relDb = (() => { try { return JSON.parse(localStorage.getItem("voctech_v78_relational_db") || "{}"); } catch (_) { return {}; } })();
    const tasks = (() => { try { return JSON.parse(localStorage.getItem("voctech_v77_kanban_tasks") || "[]"); } catch (_) { return []; } })();
    const chain = (() => { try { return JSON.parse(localStorage.getItem("voctech_v65_hash_chain") || "[]"); } catch (_) { return []; } })();
    return {
      updatedAt: new Date().toISOString(),
      specialties: customSpecs.slice(0, 300),
      cohorts: (relDb.cohort || []).slice(0, 200),
      specsRel: (relDb.spec || []).slice(0, 200),
      trainees: (relDb.trainee || []).slice(0, 400),
      tasks: tasks.slice(0, 150),
      hashChainHead: chain[0]?.hash || "",
      hashChainCount: chain.length
    };
  }

  window.v85SyncToCloud = async () => {
    const st = document.getElementById("v85-status");
    const db = getDb();
    if (!db) { if (st) st.textContent = "⚠️ خدمة Firebase غير متاحة حالياً (تأكد من الإنترنت)."; return; }
    const snap = gatherKnowledgeSnapshot();
    try {
      localStorage.setItem(KB_CACHE_KEY, JSON.stringify(snap));
      await db.collection("gamma_knowledge_base").doc("tiaret_kb_main").set(snap);
      if (st) st.textContent = `✅ تم رفع الذاكرة المعرفية الموحّدة إلى السحابة بنجاح (${snap.specialties.length} تخصص · ${snap.cohorts.length} فوج · ${snap.tasks.length} مهمة).`;
    } catch (err) {
      if (st) {
        st.textContent = (err && err.code === "permission-denied")
          ? "⚠️ قواعد Firestore ترفض الكتابة على gamma_knowledge_base — تأكد من تسجيل الدخول بحساب المدير وإضافة القاعدة الموضحة أدناه."
          : ("❌ تعذّر الرفع إلى السحابة: " + (err.message || err));
      }
    }
  };

  window.v85PullFromCloud = async () => {
    const st = document.getElementById("v85-status");
    const db = getDb();
    if (!db) { if (st) st.textContent = "⚠️ خدمة Firebase غير متاحة حالياً."; return; }
    try {
      const doc = await db.collection("gamma_knowledge_base").doc("tiaret_kb_main").get();
      if (!doc.exists) { if (st) st.textContent = "ℹ️ لا توجد نسخة معرفة محفوظة في السحابة بعد — اضغط «رفع إلى السحابة» أولاً."; return; }
      const d = doc.data() || {};
      localStorage.setItem(KB_CACHE_KEY, JSON.stringify(d));
      if (Array.isArray(d.specialties) && d.specialties.length) {
        localStorage.setItem("voctech_v84_custom_specialties", JSON.stringify(d.specialties));
      }
      if (Array.isArray(d.tasks) && d.tasks.length) {
        localStorage.setItem("voctech_v77_kanban_tasks", JSON.stringify(d.tasks));
      }
      if (st) st.textContent = `✅ تم سحب وتحديث ذاكرة غاما من السحابة (${(d.updatedAt || "").slice(0, 10)}).`;
      window.v85RunUnifiedSearch();
    } catch (err) {
      if (st) st.textContent = (err && err.code === "permission-denied")
        ? "⚠️ يلزم تسجيل الدخول بحساب المدير لقراءة gamma_knowledge_base."
        : ("❌ تعذّر السحب من السحابة: " + (err.message || err));
    }
  };

  function collectAllSearchItems() {
    const items = [];
    // 1. Institutions (35 Tiaret real — excluding POF7A)
    const insts = (typeof state !== "undefined" && Array.isArray(state.institutions))
      ? state.institutions.filter(i => !String(i.code || i.id || "").toUpperCase().includes("POF7A"))
      : [];
    insts.forEach(i => items.push({
      src: "☁️ مؤسسة", title: i.name || i.code,
      detail: `${i.commune || ""} ${i.phone ? "• هاتف: " + i.phone : ""} ${i.capTheory ? "• طاقة: " + i.capTheory : ""}`
    }));

    // 2. Staff
    const staff = (typeof state !== "undefined" && Array.isArray(state.staff)) ? state.staff : [];
    staff.forEach(s => items.push({
      src: "👤 موظف", title: s.name || "",
      detail: `${s.role || ""} ${s.specialty ? "• " + s.specialty : ""} • المنجز: ${s.completedHours || 0}/${s.requiredHours || 0} س`
    }));

    // 3. Cached cloud KB / Local V84 specialties / V78 cohorts & trainees / V77 tasks
    const kb = (() => { try { return JSON.parse(localStorage.getItem(KB_CACHE_KEY) || "null"); } catch (_) { return null; } })() || gatherKnowledgeSnapshot();
    (kb.specialties || []).forEach(sp => items.push({
      src: "🎓 تخصص RNFC", title: `${sp.code ? sp.code + " — " : ""}${sp.name}`, detail: sp.branch || ""
    }));
    (kb.cohorts || []).forEach(c => items.push({
      src: "👥 فوج", title: c.label || "", detail: `المقاعد: ${c.seats || 0} ${c.end ? "• نهاية: " + c.end : ""}`
    }));
    (kb.trainees || []).forEach(t => items.push({
      src: "🧑‍🎓 متربص", title: t.name || "", detail: t.status || ""
    }));
    (kb.tasks || []).forEach(t => items.push({
      src: "📋 مهمة", title: t.title || "", detail: t.status || ""
    }));
    return items;
  }

  window.v85RunUnifiedSearch = () => {
    const q = norm(document.getElementById("v85-q")?.value || "");
    const out = document.getElementById("v85-results");
    if (!out) return;
    const all = collectAllSearchItems();
    const hits = q ? all.filter(it => norm(it.title + " " + it.detail + " " + it.src).includes(q)) : all.slice(0, 18);
    if (!hits.length) {
      out.innerHTML = `<div class="rounded-xl bg-[#0e1627] border border-white/10 p-3 text-center text-slate-400">لا توجد نتائج مطابقة داخل السحابة أو الذاكرة المحلية.</div>`;
      return;
    }
    out.innerHTML = hits.slice(0, 30).map(h => `
      <div class="rounded-xl bg-[#0e1627] border border-white/10 p-2.5 flex justify-between items-start gap-2">
        <div>
          <div class="text-xs font-bold text-white">${esc(h.title)}</div>
          <div class="text-[10.5px] text-slate-300 mt-0.5">${esc(h.detail)}</div>
        </div>
        <span class="text-[9.5px] px-2 py-0.5 rounded-full bg-[#e5b869]/15 border border-[#e5b869]/35 text-[#e5b869] whitespace-nowrap">${esc(h.src)}</span>
      </div>
    `).join("");
    if (q && typeof voiceEmpSay === "function" && window.__v85SpeakNext) {
      window.__v85SpeakNext = false;
      voiceEmpSay(`وجدتُ لك يا خالد ${hits.length} نتيجة. أبرزها: ${hits[0].title}.`, false);
    }
  };

  window.openV85CloudSearchModal = () => {
    let m = document.getElementById("v85-cloud-modal");
    if (!m) {
      m = document.createElement("div");
      m.id = "v85-cloud-modal";
      m.className = "fixed inset-0 z-[10120] bg-[#04070d]/92 backdrop-blur-lg flex items-center justify-center p-3";
      document.body.appendChild(m);
    }
    m.innerHTML = `
      <div class="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#070b14] border border-[#e5b869]/45 shadow-2xl text-right" dir="rtl">
        <div class="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <div class="text-base font-extrabold text-[#e5b869]">☁️ باحث غاما السحابي الموحّد (V85)</div>
            <div class="text-[10.5px] text-slate-400">تخزين كل المعارف والبيانات في Firebase Cloud Firestore والبحث الموحّد منها فوراً</div>
          </div>
          <button type="button" onclick="document.getElementById('v85-cloud-modal').classList.add('hidden')" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold">✕</button>
        </div>
        <div class="p-4 space-y-3 text-xs text-slate-200">
          <div class="flex gap-2 flex-wrap">
            <input id="v85-q" oninput="v85RunUnifiedSearch()" onkeydown="if(event.key==='Enter'){window.__v85SpeakNext=true;v85RunUnifiedSearch();}" placeholder="ابحث في كل بياناتك السحابية: مؤسسة، موظف، تخصص، فوج، متربص، مهمة…" class="flex-1 min-w-[210px] rounded-2xl bg-[#0e1627] border border-[#e5b869]/40 px-3.5 py-2 text-xs text-white"/>
            <button type="button" onclick="window.__v85SpeakNext=true;v85RunUnifiedSearch();" class="px-4 py-2 rounded-2xl bg-[#e5b869] text-[#070b14] font-extrabold">🔍 بحث + قراءة</button>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="v85SyncToCloud()" class="px-3.5 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/45 text-sky-100 font-bold">☁️ رفع كل بيانات غاما إلى السحابة</button>
            <button type="button" onclick="v85PullFromCloud()" class="px-3.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-100 font-bold">📥 سحب وتحديث من السحابة</button>
          </div>
          <div id="v85-status" class="text-[10.5px] text-amber-200"></div>
          <div id="v85-results" class="space-y-2 max-h-72 overflow-y-auto"></div>
          <details class="rounded-2xl bg-[#0e1627] border border-white/10 p-3 text-[10.5px]">
            <summary class="cursor-pointer font-bold text-[#e5b869]">🔐 قاعدة أمان Firestore لحماية الفضاء السحابي (gamma_knowledge_base)</summary>
            <pre dir="ltr" class="mt-2 p-2 rounded-lg bg-[#070b14] text-emerald-200 overflow-x-auto">match /gamma_knowledge_base/{docId} {
  allow read, write: if request.auth != null
                     && request.auth.token.email == 'app14khaled@gmail.com';
}</pre>
          </details>
        </div>
      </div>
    `;
    m.classList.remove("hidden");
    window.v85RunUnifiedSearch();
  };

  // Hook into V73 Radial Brain & Voice Commands
  const hook = () => {
    if (typeof window.openV73RadialBrainModal === "function" && !window.__v85BrainHooked) {
      window.__v85BrainHooked = true;
      const orig = window.openV73RadialBrainModal;
      window.openV73RadialBrainModal = function () {
        orig();
        const strip = document.querySelector("#v73-radial-modal .flex.flex-wrap.gap-2.justify-center.pt-1");
        if (strip && !strip.dataset.v85) {
          strip.dataset.v85 = "1";
          strip.insertAdjacentHTML("afterbegin", `<button type="button" onclick="_v73PulseAndLaunch('api','openV85CloudSearchModal')" class="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/55 text-[10.5px] text-sky-200 font-extrabold">☁️ البحث السحابي (V85)</button>`);
        }
      };
    }
    if (typeof window.handleVoiceEmployeeCommand === "function" && !window.__v85VoiceHooked) {
      window.__v85VoiceHooked = true;
      const origCmd = window.handleVoiceEmployeeCommand;
      window.handleVoiceEmployeeCommand = async function (rawCmd) {
        const cmd = String(rawCmd || "").trim();
        if (/بحث سحابي|فضاء سحابي|ابحث في السحابة|سحابة|مزامنة المعرفة/.test(cmd)) {
          window.openV85CloudSearchModal();
          if (typeof voiceEmpSay === "function") voiceEmpSay("فتحتُ لك باحث غاما السحابي الموحّد يا خالد.", false);
          return;
        }
        return origCmd(cmd);
      };
    }
  };
  setTimeout(hook, 700);
})();
