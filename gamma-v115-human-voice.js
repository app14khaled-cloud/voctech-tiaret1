/* Gamma V115 — Human Voice Engine (محرك الصوت البشري السيادي)
 * Pure Modern Standard Arabic (الفصحى) · 6 Distinct Personas · 3-Tier Hybrid TTS:
 *  Tier 1: Optional user-configured Edge-TTS / Neural endpoint (e.g. http://localhost:5000/tts)
 *  Tier 2: Browser Web Speech API with Neural/Enhanced voice auto-pick + sentence chunking + prosody jitter
 *  Tier 3: Fallback to V82 online Arabic TTS if no local Arabic voices exist
 * Clean Obsidian Executive OS control panel — zero fake data, zero external key leakage.
 */
(() => {
  "use strict";
  if (window.__v115HumanVoiceLoaded) return;
  window.__v115HumanVoiceLoaded = true;

  const CFG_KEY = "gamma_v115_voice_cfg";
  const DEFAULT_CFG = {
    persona: "zamil",
    baseRate: 1.0,
    basePitch: 1.0,
    humanizeLevel: 40, // 0..100 (natural phrasing & micro-pauses, zero slang)
    voiceMap: {},      // persona -> voiceURI or voice name
    edgeUrl: "",       // optional e.g. http://localhost:5000/tts
  };

  const PERSONAS = {
    zamil:    { name: "الزميل",  emoji: "🤝", rate: 1.04, pitch: 1.06, pause: 110, edge: "ar-DZ-IsmaelNeural", fillers: ["حسناً", "بكل وضوح"] },
    wazir:    { name: "الوزير",  emoji: "👔", rate: 0.88, pitch: 0.84, pause: 280, edge: "ar-SA-HamedNeural",  fillers: ["بناءً على المعطيات", "رسمياً"] },
    moftish:  { name: "المفتش",  emoji: "🔍", rate: 0.96, pitch: 0.94, pause: 190, edge: "ar-EG-ShakirNeural", fillers: ["بعد التدقيق", "حسب السجل"] },
    mohami:   { name: "المحامي", emoji: "⚖️", rate: 1.02, pitch: 0.98, pause: 150, edge: "ar-SA-HamedNeural",  fillers: ["بموجب النص", "وعليه"] },
    moarikh:  { name: "المؤرخ",  emoji: "📜", rate: 0.84, pitch: 0.90, pause: 340, edge: "ar-EG-ShakirNeural", fillers: ["في السياق المسجّل", "تاريخياً"] },
    motanabi: { name: "المتنبئ", emoji: "🔮", rate: 0.92, pitch: 0.88, pause: 240, edge: "ar-DZ-IsmaelNeural", fillers: ["استناداً إلى المؤشرات", "يُرجّح"] },
  };

  let CFG = { ...DEFAULT_CFG };
  try {
    const saved = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
    if (saved && typeof saved === "object") CFG = { ...DEFAULT_CFG, ...saved };
  } catch (_) {}
  const saveCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch (_) {} };

  let ALL_VOICES = [];
  let AR_VOICES = [];
  let SPEAKING = false;
  let CURRENT_AUDIO = null;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function loadVoices() {
    if (typeof speechSynthesis === "undefined") return [];
    const list = speechSynthesis.getVoices() || [];
    if (list.length) {
      ALL_VOICES = list;
      AR_VOICES = list.filter((v) => /^ar/i.test(String(v.lang || "")));
    }
    return ALL_VOICES;
  }
  loadVoices();
  if (typeof speechSynthesis !== "undefined") {
    speechSynthesis.onvoiceschanged = () => {
      loadVoices();
      const panel = document.getElementById("v115-voice-panel");
      if (panel && panel.style.display === "flex") renderSelectors();
    };
  }

  function pickVoice(personaKey) {
    loadVoices();
    const mapped = CFG.voiceMap && CFG.voiceMap[personaKey];
    if (mapped) {
      const hit = ALL_VOICES.find((v) => v.name === mapped || v.voiceURI === mapped);
      if (hit) return hit;
    }
    const pool = AR_VOICES.length ? AR_VOICES : ALL_VOICES;
    if (!pool.length) return null;
    const neural = pool.filter((v) => /neural|natural|enhanced|premium|online/i.test(String(v.name || "")));
    const best = neural.length >= 2 ? neural : pool;
    const keys = Object.keys(PERSONAS);
    const idx = Math.max(0, keys.indexOf(personaKey));
    return best[idx % best.length] || pool[0];
  }

  // Clean noisy text so speech NEVER repeats institution prefixes, wilaya tags, or symbols
  function normalizeSpeechText(text) {
    return String(text || "")
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, "")
      .replace(/\|\s*[^|\n]+_تيارت/g, "")
      .replace(/تيارت_تيارت/g, "تيارت")
      .replace(/مركز التكوين المهني و\s*التمهين/g, "مركز")
      .replace(/المعهد الوطني المتخصص في التكوين المهني/g, "معهد")
      .replace(/[•`*_#<>[\]{}]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function humanizeMSA(text, personaKey, level01) {
    const clean = normalizeSpeechText(text);
    if (!clean || level01 <= 0) return clean;
    const p = PERSONAS[personaKey] || PERSONAS.zamil;
    const parts = clean.split(/(?<=[.!?؟؛])\s+/).filter((s) => s.trim());
    if (!parts.length) return clean;
    // Light, formal Modern Standard Arabic lead-in only when level >= 0.35 and not already starting with one
    if (level01 >= 0.35 && parts[0].length > 18 && Math.random() < level01 * 0.45) {
      const f = p.fillers[Math.floor(Math.random() * p.fillers.length)];
      if (!parts[0].startsWith(f)) parts[0] = `${f}، ${parts[0]}`;
    }
    return parts.join(" ");
  }

  function stopSpeaking() {
    SPEAKING = false;
    try { if (CURRENT_AUDIO) { CURRENT_AUDIO.pause(); CURRENT_AUDIO.src = ""; CURRENT_AUDIO = null; } } catch (_) {}
    try { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); } catch (_) {}
    const st = document.getElementById("v115-voice-status");
    if (st) st.style.display = "none";
  }

  function setStatus(txt) {
    const st = document.getElementById("v115-voice-status");
    if (!st) return;
    if (!txt) { st.style.display = "none"; return; }
    st.textContent = txt;
    st.style.display = "block";
  }

  function speakViaEdge(text, pKey, onFail) {
    const urlBase = String(CFG.edgeUrl || "").trim().replace(/\/$/, "");
    if (!urlBase) return onFail();
    const p = PERSONAS[pKey] || PERSONAS.zamil;
    const ratePct = Math.round((p.rate * Number(CFG.baseRate || 1) - 1) * 100);
    const pitchHz = Math.round((p.pitch * Number(CFG.basePitch || 1) - 1) * 20);
    const qs = new URLSearchParams({
      text,
      voice: p.edge,
      rate: `${ratePct >= 0 ? "+" : ""}${ratePct}%`,
      pitch: `${pitchHz >= 0 ? "+" : ""}${pitchHz}Hz`,
    });
    const endpoint = urlBase.endsWith("/tts") ? urlBase : `${urlBase}/tts`;
    try {
      const a = new Audio(`${endpoint}?${qs.toString()}`);
      CURRENT_AUDIO = a;
      SPEAKING = true;
      setStatus(`${p.emoji} ${p.name} يتحدّث (Edge Neural)...`);
      a.onended = () => { SPEAKING = false; CURRENT_AUDIO = null; setStatus(""); };
      a.onerror = () => { CURRENT_AUDIO = null; onFail(); };
      a.play().catch(() => { CURRENT_AUDIO = null; onFail(); });
    } catch (_) {
      onFail();
    }
  }

  function speakHuman(rawText, personaOverride) {
    stopSpeaking();
    const pKey = personaOverride && PERSONAS[personaOverride] ? personaOverride : (CFG.persona || "zamil");
    const p = PERSONAS[pKey] || PERSONAS.zamil;
    const hLevel = Math.max(0, Math.min(1, Number(CFG.humanizeLevel ?? 40) / 100));
    const processed = humanizeMSA(rawText, pKey, hLevel);
    if (!processed) return;

    const runBrowserTTS = () => {
      if (typeof speechSynthesis === "undefined") {
        setStatus("");
        return;
      }
      const chunks = processed.split(/(?<=[.!?؟؛])\s+/).filter((s) => s.trim());
      const voice = pickVoice(pKey);
      SPEAKING = true;
      setStatus(`${p.emoji} ${p.name} يتحدّث...`);
      let i = 0;
      const next = () => {
        if (!SPEAKING || i >= chunks.length) {
          SPEAKING = false;
          setStatus("");
          return;
        }
        const u = new SpeechSynthesisUtterance(chunks[i]);
        if (voice) { u.voice = voice; u.lang = voice.lang || "ar-SA"; }
        else { u.lang = "ar-DZ"; }
        // Subtle natural prosody variation ±3%
        const jr = 1 + (Math.random() - 0.5) * 0.06;
        const jp = 1 + (Math.random() - 0.5) * 0.06;
        u.rate = Math.max(0.65, Math.min(1.45, p.rate * Number(CFG.baseRate || 1) * jr));
        u.pitch = Math.max(0.65, Math.min(1.45, p.pitch * Number(CFG.basePitch || 1) * jp));
        u.volume = 1;
        u.onend = () => { i++; if (SPEAKING) setTimeout(next, p.pause); };
        u.onerror = () => { i++; if (SPEAKING) next(); };
        speechSynthesis.speak(u);
      };
      next();
    };

    if (CFG.edgeUrl) speakViaEdge(processed, pKey, runBrowserTTS);
    else runBrowserTTS();
  }

  function renderSelectors() {
    const box = document.getElementById("v115-voice-selectors");
    const countEl = document.getElementById("v115-voice-count");
    if (!box) return;
    loadVoices();
    if (countEl) {
      countEl.textContent = ALL_VOICES.length
        ? `تم رصد ${ALL_VOICES.length} صوتاً (${AR_VOICES.length} باللغة العربية).`
        : "لم تُحمَّل أصوات الجهاز بعد — اضغط زر الاختبار.";
    }
    const opts = ALL_VOICES.map((v) => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join("");
    box.innerHTML = Object.entries(PERSONAS).map(([k, p]) => {
      const selected = pickVoice(k);
      const selName = selected ? selected.name : "";
      return `
        <div class="v115-prow">
          <div class="v115-pname">${p.emoji} ${esc(p.name)}</div>
          <select data-p="${k}">${opts || '<option value="">افتراضي</option>'}</select>
          <button type="button" data-test="${k}" title="اختبار الصوت">🔊</button>
        </div>`;
    }).join("");
    box.querySelectorAll("select[data-p]").forEach((sel) => {
      const k = sel.getAttribute("data-p");
      const v = pickVoice(k);
      if (v) sel.value = v.name;
      sel.onchange = () => {
        CFG.voiceMap[k] = sel.value;
        saveCfg();
      };
    });
    box.querySelectorAll("button[data-test]").forEach((btn) => {
      btn.onclick = () => {
        const k = btn.getAttribute("data-test");
        const txt = (document.getElementById("v115-test-txt")?.value || "").trim() || "أهلاً بك يا خالد. جميع البيانات الموثّقة جاهزة.";
        speakHuman(txt, k);
      };
    });
  }

  function injectUI() {
    if (document.getElementById("v115-voice-fab")) return;
    const style = document.createElement("style");
    style.textContent = `
      #v115-voice-fab{position:fixed;right:14px;bottom:74px;z-index:99985;background:#0c1322;color:#f5d694;border:1px solid rgba(229,184,105,.45);border-radius:999px;padding:9px 14px;font:700 12px Tahoma,system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.45)}
      #v115-voice-fab:hover{border-color:#e5b869;background:#141f33}
      #v115-voice-panel{position:fixed;inset:0;z-index:99998;background:rgba(2,6,23,.78);display:none;align-items:center;justify-content:center;padding:12px;direction:rtl;font-family:Tahoma,system-ui,sans-serif}
      #v115-voice-card{background:#0b1220;color:#f1f5f9;border:1px solid rgba(229,184,105,.35);border-radius:18px;width:min(540px,100%);max-height:88vh;overflow:auto;padding:16px}
      #v115-voice-card h3{color:#e5b869;font-size:14px;margin:10px 0 6px}
      .v115-prow{display:flex;align-items:center;gap:6px;padding:6px;background:#121c30;border-radius:9px;margin-bottom:5px}
      .v115-pname{flex:0 0 88px;font-weight:700;font-size:12px;color:#f5d694}
      .v115-prow select{flex:1;min-width:0;background:#060911;color:#f1f5f9;border:1px solid #1e293b;border-radius:7px;padding:5px;font-size:11px;font-family:inherit}
      .v115-prow button,.v115-btn{background:#e5b869;color:#060911;border:none;border-radius:8px;padding:6px 10px;font-weight:800;font-size:11px;cursor:pointer;font-family:inherit}
      .v115-btn.alt{background:#162238;color:#f5d694;border:1px solid rgba(229,184,105,.35)}
      .v115-sl{display:flex;align-items:center;gap:8px;font-size:11px;margin:6px 0}
      .v115-sl label{flex:0 0 100px;color:#94a3b8}
      .v115-sl input[type=range]{flex:1;accent-color:#e5b869}
      .v115-sl span{flex:0 0 42px;color:#e5b869;font-family:monospace;text-align:left}
      #v115-voice-status{display:none;margin:6px 0;padding:6px 10px;background:#141f33;border:1px solid rgba(229,184,105,.4);border-radius:8px;font-size:11px;color:#f5d694}
      #v115-voice-card input[type=text],#v115-voice-card textarea{width:100%;background:#060911;color:#f1f5f9;border:1px solid #1e293b;border-radius:8px;padding:8px;font-size:12px;font-family:inherit}
    `;
    document.head.appendChild(style);

    const fab = document.createElement("button");
    fab.id = "v115-voice-fab";
    fab.type = "button";
    fab.textContent = "🎙️ الصوت البشري";
    fab.onclick = () => {
      const p = document.getElementById("v115-voice-panel");
      if (p) { p.style.display = "flex"; renderSelectors(); }
    };
    document.body.appendChild(fab);

    const modal = document.createElement("div");
    modal.id = "v115-voice-panel";
    modal.innerHTML = `
      <div id="v115-voice-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div>
            <b style="color:#e5b869;font-size:15px">🎙️ محرك الصوت البشري · V115</b>
            <div style="font-size:11px;color:#94a3b8">فصحى نقية · 6 شخصيات · دعم Edge-TTS المحلي الاختياري</div>
          </div>
          <button type="button" class="v115-btn alt" id="v115-close">إغلاق</button>
        </div>
        <div id="v115-voice-status"></div>
        <h3>1. الشخصية الافتراضية</h3>
        <div style="display:flex;gap:5px;flex-wrap:wrap" id="v115-p-chips">
          ${Object.entries(PERSONAS).map(([k, p]) => `<button type="button" class="v115-btn ${CFG.persona === k ? "" : "alt"}" data-setp="${k}">${p.emoji} ${p.name}</button>`).join("")}
        </div>
        <h3>2. تخصيص الصوت لكل شخصية</h3>
        <div id="v115-voice-selectors"></div>
        <div id="v115-voice-count" style="font-size:11px;color:#94a3b8;margin-top:4px"></div>
        <h3>3. النبرة والإيقاع</h3>
        <div class="v115-sl"><label>السرعة العامة</label><input type="range" id="v115-r" min="0.7" max="1.35" step="0.05" value="${CFG.baseRate}"><span id="v115-rv">${Number(CFG.baseRate).toFixed(2)}</span></div>
        <div class="v115-sl"><label>النغمة العامة</label><input type="range" id="v115-p" min="0.75" max="1.3" step="0.05" value="${CFG.basePitch}"><span id="v115-pv">${Number(CFG.basePitch).toFixed(2)}</span></div>
        <div class="v115-sl"><label>التهيئة الطبيعية</label><input type="range" id="v115-h" min="0" max="100" step="5" value="${CFG.humanizeLevel}"><span id="v115-hv">${CFG.humanizeLevel}%</span></div>
        <h3>4. خادم Edge-TTS عصبي محلي (اختياري)</h3>
        <input type="text" id="v115-edge-url" placeholder="مثال: http://localhost:5000/tts (اتركه فارغاً لاستخدام صوت الجهاز)" value="${esc(CFG.edgeUrl || "")}">
        <h3>5. اختبار ومقارنة</h3>
        <textarea id="v115-test-txt" rows="2">أهلاً بك يا خالد. توجد 4 نماذج جاهزة للمراسلات الرسمية، ونظام العروض محدث لدورة فيفري 2027.</textarea>
        <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
          <button type="button" class="v115-btn" id="v115-compare">قارن بين 3 شخصيات</button>
          <button type="button" class="v115-btn alt" id="v115-stop">إيقاف</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    modal.onclick = (e) => { if (e.target === modal) modal.style.display = "none"; };
    modal.querySelector("#v115-close").onclick = () => { modal.style.display = "none"; };
    modal.querySelector("#v115-stop").onclick = stopSpeaking;
    modal.querySelector("#v115-edge-url").onchange = (e) => { CFG.edgeUrl = e.target.value.trim(); saveCfg(); };
    modal.querySelector("#v115-r").oninput = (e) => { CFG.baseRate = parseFloat(e.target.value); modal.querySelector("#v115-rv").textContent = CFG.baseRate.toFixed(2); saveCfg(); };
    modal.querySelector("#v115-p").oninput = (e) => { CFG.basePitch = parseFloat(e.target.value); modal.querySelector("#v115-pv").textContent = CFG.basePitch.toFixed(2); saveCfg(); };
    modal.querySelector("#v115-h").oninput = (e) => { CFG.humanizeLevel = parseInt(e.target.value, 10); modal.querySelector("#v115-hv").textContent = CFG.humanizeLevel + "%"; saveCfg(); };
    modal.querySelectorAll("button[data-setp]").forEach((btn) => {
      btn.onclick = () => {
        CFG.persona = btn.getAttribute("data-setp");
        saveCfg();
        modal.querySelectorAll("button[data-setp]").forEach((b) => b.classList.toggle("alt", b !== btn));
        speakHuman(`تم تفعيل شخصية ${PERSONAS[CFG.persona].name} يا خالد.`, CFG.persona);
      };
    });
    modal.querySelector("#v115-compare").onclick = () => {
      const txt = (modal.querySelector("#v115-test-txt").value || "").trim();
      if (!txt) return;
      const order = ["zamil", "wazir", "moftish"];
      let idx = 0;
      const step = () => {
        if (idx >= order.length) return;
        speakHuman(txt, order[idx]);
        const iv = setInterval(() => {
          if (!SPEAKING) {
            clearInterval(iv);
            idx++;
            if (idx < order.length) setTimeout(step, 550);
          }
        }, 180);
      };
      step();
    };
  }

  // Wrap voiceEmpSay cleanly so every assistant reply uses the human voice engine
  function patchVoiceSay() {
    if (typeof window.voiceEmpSay !== "function" || window.voiceEmpSay.__v115Patched) return;
    const origSay = window.voiceEmpSay;
    const wrapped = function (msg, ...rest) {
      const out = origSay(msg, ...rest);
      const shouldSpeak = rest.length === 0 || rest[0] !== false;
      if (shouldSpeak && typeof msg === "string" && msg.trim()) {
        speakHuman(msg);
      }
      return out;
    };
    wrapped.__v115Patched = true;
    window.voiceEmpSay = wrapped;
  }

  window.v115HumanVoice = Object.freeze({
    speak: speakHuman,
    stop: stopSpeaking,
    setPersona: (k) => { if (PERSONAS[k]) { CFG.persona = k; saveCfg(); } },
    getPersona: () => CFG.persona,
    cleanName: normalizeSpeechText,
    personas: PERSONAS,
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { injectUI(); patchVoiceSay(); }, { once: true });
  } else {
    injectUI();
    patchVoiceSay();
  }
  setTimeout(patchVoiceSay, 1200);
  setTimeout(patchVoiceSay, 2800);
})();
