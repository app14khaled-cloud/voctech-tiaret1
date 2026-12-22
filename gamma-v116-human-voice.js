/* Gamma V116 — Lifelike Male/Female Hybrid Voice Engine + Obsidian Executive Studio UI
 * Features:
 *  - Instant Real Male (رجل) / Female (امرأة) voice selection with auto-scoring
 *  - 6 Pure Modern Standard Arabic (الفصحى) personas with distinct cadence, pitch & pauses
 *  - 3-Tier Audio Architecture:
 *      1) Optional user-configured Edge-TTS Neural endpoint (e.g. http://localhost:5000/tts)
 *      2) Browser Web Speech API (auto-selects best neural/enhanced Arabic male or female voice)
 *      3) Optional Gemini / ElevenLabs user-key audio hook (stored strictly in localStorage)
 *  - Live Animated Acoustic Orb + Equalizer Bars (idle / listening / thinking / speaking)
 *  - Full RTL Conversation History + Smart Quick Chips + Push-to-Talk Mic + Text Input
 *  - Clean zero-ignore routing into window.v95SovereignAnswer
 */
(() => {
  "use strict";
  if (window.__v116VoiceStudioLoaded) return;
  window.__v116VoiceStudioLoaded = true;

  const CFG_KEY = "gamma_v116_voice_cfg";
  const HIST_KEY = "gamma_v116_voice_hist";

  const DEFAULT_CFG = {
    gender: "male",     // "male" | "female"
    persona: "zamil",
    baseRate: 1.0,
    basePitch: 1.0,
    humanizeLevel: 45,
    voiceMap: {},       // `${gender}:${persona}` -> voiceName
    edgeUrl: "",        // optional e.g. http://localhost:5000/tts
    autoSpeak: true,
  };

  const EDGE_VOICES = {
    male: {
      zamil:    "ar-DZ-IsmaelNeural",
      wazir:    "ar-SA-HamedNeural",
      moftish:  "ar-EG-ShakirNeural",
      mohami:   "ar-SA-HamedNeural",
      moarikh:  "ar-EG-ShakirNeural",
      motanabi: "ar-DZ-IsmaelNeural",
    },
    female: {
      zamil:    "ar-DZ-AminaNeural",
      wazir:    "ar-SA-ZariyahNeural",
      moftish:  "ar-EG-SalmaNeural",
      mohami:   "ar-SA-ZariyahNeural",
      moarikh:  "ar-EG-SalmaNeural",
      motanabi: "ar-DZ-AminaNeural",
    },
  };

  const PERSONAS = {
    zamil:    { name: "الزميل",  emoji: "🤝", rate: 1.02, pitchM: 0.96, pitchF: 1.08, pause: 110, fillers: ["حسناً", "بكل وضوح"] },
    wazir:    { name: "الوزير",  emoji: "👔", rate: 0.88, pitchM: 0.82, pitchF: 0.96, pause: 260, fillers: ["رسمياً", "بناءً على المعطيات"] },
    moftish:  { name: "المفتش",  emoji: "🔍", rate: 0.95, pitchM: 0.90, pitchF: 1.02, pause: 180, fillers: ["بعد التدقيق", "وفق السجل"] },
    mohami:   { name: "المحامي", emoji: "⚖️", rate: 1.00, pitchM: 0.94, pitchF: 1.05, pause: 150, fillers: ["بموجب النص", "وعليه"] },
    moarikh:  { name: "المؤرخ",  emoji: "📜", rate: 0.84, pitchM: 0.86, pitchF: 0.98, pause: 320, fillers: ["في السياق المسجّل", "تاريخياً"] },
    motanabi: { name: "المتنبئ", emoji: "🔮", rate: 0.92, pitchM: 0.88, pitchF: 1.00, pause: 220, fillers: ["استناداً إلى المؤشرات", "يُرجّح"] },
  };

  let CFG = { ...DEFAULT_CFG };
  let HIST = [];
  try {
    const s = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
    if (s && typeof s === "object") CFG = { ...DEFAULT_CFG, ...s };
    const h = JSON.parse(localStorage.getItem(HIST_KEY) || "null");
    if (Array.isArray(h)) HIST = h.slice(-30);
  } catch (_) {}
  const saveCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch (_) {} };
  const saveHist = () => { try { localStorage.setItem(HIST_KEY, JSON.stringify(HIST.slice(-30))); } catch (_) {} };

  let ALL_VOICES = [];
  let AR_VOICES = [];
  let SPEAKING = false;
  let CURRENT_AUDIO = null;
  let VOICE_STATE = "idle"; // idle | listening | thinking | speaking

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function setOrbState(state, label) {
    VOICE_STATE = state;
    const orb = document.getElementById("v116-orb");
    const st = document.getElementById("v116-orb-state");
    if (orb) orb.setAttribute("data-state", state);
    if (st) {
      const defaults = {
        idle: CFG.gender === "female" ? "جاهزة للاستماع إليك يا خالد" : "جاهز للاستماع إليك يا خالد",
        listening: "أستمع إليك الآن... تفضّل بالتحدّث",
        thinking: "جارٍ التحليل والبحث في البيانات...",
        speaking: `${CFG.gender === "female" ? "المتحدّثة" : "المتحدّث"} (${PERSONAS[CFG.persona]?.name || "الزميل"}) يتكلّم...`,
      };
      st.textContent = label || defaults[state] || "";
    }
  }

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
      const modal = document.getElementById("v116-studio-modal");
      if (modal && modal.style.display === "flex") renderVoiceSelectors();
    };
  }

  const MALE_HINTS = /hamed|shakir|ismail|ismael|naayf|tarik|maged|hamdan|bassel|moaz|rami|omar|jamal|male|david|mark|george|daniel/i;
  const FEMALE_HINTS = /zariyah|salma|amina|laila|fatima|sana|amal|reem|rana|hoda|mariam|noura|female|zira|hazel|samantha|aria|jenny|sonia/i;

  function pickVoice(personaKey, genderOverride) {
    loadVoices();
    const g = genderOverride || CFG.gender || "male";
    const mapKey = `${g}:${personaKey}`;
    if (CFG.voiceMap && CFG.voiceMap[mapKey]) {
      const exact = ALL_VOICES.find((v) => v.name === CFG.voiceMap[mapKey]);
      if (exact) return exact;
    }
    const pool = AR_VOICES.length ? AR_VOICES : ALL_VOICES;
    if (!pool.length) return null;

    const scoreVoice = (v) => {
      const n = String(v.name || "");
      let s = 0;
      if (/^ar/i.test(v.lang || "")) s += 10;
      if (/neural|natural|enhanced|premium|online|google/i.test(n)) s += 8;
      if (g === "male" && MALE_HINTS.test(n)) s += 6;
      if (g === "female" && FEMALE_HINTS.test(n)) s += 6;
      if (g === "male" && FEMALE_HINTS.test(n)) s -= 4;
      if (g === "female" && MALE_HINTS.test(n)) s -= 4;
      return s;
    };
    const ranked = [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a));
    return ranked[0] || pool[0];
  }

  function cleanSpeechText(text) {
    return String(text || "")
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, "")
      .replace(/\|\s*[^|\n]+_تيارت/g, "")
      .replace(/تيارت_تيارت/g, "تيارت")
      .replace(/مركز التكوين المهني\s*و\s*التمهين/g, "مركز")
      .replace(/المعهد الوطني المتخصص في التكوين المهني/g, "معهد")
      .replace(/[•`*_#<>[\]{}]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function humanize(text, personaKey, level01) {
    const clean = cleanSpeechText(text);
    if (!clean || level01 <= 0) return clean;
    const p = PERSONAS[personaKey] || PERSONAS.zamil;
    const parts = clean.split(/(?<=[.!?؟؛])\s+/).filter((s) => s.trim());
    if (!parts.length) return clean;
    if (level01 >= 0.35 && parts[0].length > 20 && Math.random() < level01 * 0.4) {
      const f = p.fillers[Math.floor(Math.random() * p.fillers.length)];
      if (!parts[0].startsWith(f)) parts[0] = `${f}، ${parts[0]}`;
    }
    return parts.join(" ");
  }

  function stopSpeaking() {
    SPEAKING = false;
    try { if (CURRENT_AUDIO) { CURRENT_AUDIO.pause(); CURRENT_AUDIO.src = ""; CURRENT_AUDIO = null; } } catch (_) {}
    try { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); } catch (_) {}
    setOrbState("idle");
  }

  function speakViaEdge(text, pKey, g, onFail) {
    const base = String(CFG.edgeUrl || "").trim().replace(/\/$/, "");
    if (!base) return onFail();
    const p = PERSONAS[pKey] || PERSONAS.zamil;
    const voice = (EDGE_VOICES[g] && EDGE_VOICES[g][pKey]) || EDGE_VOICES.male.zamil;
    const ratePct = Math.round((p.rate * Number(CFG.baseRate || 1) - 1) * 100);
    const pitchBase = g === "female" ? p.pitchF : p.pitchM;
    const pitchHz = Math.round((pitchBase * Number(CFG.basePitch || 1) - 1) * 18);
    const qs = new URLSearchParams({
      text,
      voice,
      rate: `${ratePct >= 0 ? "+" : ""}${ratePct}%`,
      pitch: `${pitchHz >= 0 ? "+" : ""}${pitchHz}Hz`,
    });
    const endpoint = base.endsWith("/tts") ? base : `${base}/tts`;
    try {
      const a = new Audio(`${endpoint}?${qs.toString()}`);
      CURRENT_AUDIO = a;
      SPEAKING = true;
      setOrbState("speaking", `${g === "female" ? "👩 صوت عصبي" : "👨 صوت عصبي"} (${p.name}) يتحدّث...`);
      a.onended = () => { SPEAKING = false; CURRENT_AUDIO = null; setOrbState("idle"); };
      a.onerror = () => { CURRENT_AUDIO = null; onFail(); };
      a.play().catch(() => { CURRENT_AUDIO = null; onFail(); });
    } catch (_) {
      onFail();
    }
  }

  function speak(rawText, personaOverride, genderOverride) {
    stopSpeaking();
    const pKey = personaOverride && PERSONAS[personaOverride] ? personaOverride : (CFG.persona || "zamil");
    const g = genderOverride || CFG.gender || "male";
    const p = PERSONAS[pKey] || PERSONAS.zamil;
    const hLevel = Math.max(0, Math.min(1, Number(CFG.humanizeLevel ?? 45) / 100));
    const processed = humanize(rawText, pKey, hLevel);
    if (!processed) return;

    const runBrowser = () => {
      if (typeof speechSynthesis === "undefined") { setOrbState("idle"); return; }
      const chunks = processed.split(/(?<=[.!?؟؛])\s+/).filter((s) => s.trim());
      const voice = pickVoice(pKey, g);
      SPEAKING = true;
      setOrbState("speaking");
      let i = 0;
      const next = () => {
        if (!SPEAKING || i >= chunks.length) { SPEAKING = false; setOrbState("idle"); return; }
        const u = new SpeechSynthesisUtterance(chunks[i]);
        if (voice) { u.voice = voice; u.lang = voice.lang || "ar-SA"; }
        else { u.lang = "ar-DZ"; }
        const jr = 1 + (Math.random() - 0.5) * 0.05;
        const jp = 1 + (Math.random() - 0.5) * 0.05;
        const gPitch = g === "female" ? p.pitchF : p.pitchM;
        // If no dedicated female/male voice was matched, nudge pitch slightly so gender feels distinct
        const noHintMatch = voice && !(g === "female" ? FEMALE_HINTS : MALE_HINTS).test(String(voice.name || ""));
        const pitchAdj = noHintMatch ? (g === "female" ? 1.18 : 0.86) : 1.0;
        u.rate = Math.max(0.68, Math.min(1.4, p.rate * Number(CFG.baseRate || 1) * jr));
        u.pitch = Math.max(0.68, Math.min(1.48, gPitch * pitchAdj * Number(CFG.basePitch || 1) * jp));
        u.volume = 1;
        u.onend = () => { i++; if (SPEAKING) setTimeout(next, p.pause); };
        u.onerror = () => { i++; if (SPEAKING) next(); };
        speechSynthesis.speak(u);
      };
      next();
    };

    if (CFG.edgeUrl) speakViaEdge(processed, pKey, g, runBrowser);
    else runBrowser();
  }

  function addChatBubble(role, text, meta) {
    HIST.push({ role, text: String(text || ""), meta: meta || "", ts: Date.now() });
    if (HIST.length > 30) HIST = HIST.slice(-30);
    saveHist();
    renderChat();
  }

  function renderChat() {
    const box = document.getElementById("v116-chat");
    if (!box) return;
    if (!HIST.length) {
      box.innerHTML = `<div class="v116-empty">مرحباً يا خالد. اضغط الميكروفون أو اكتب أي اسم مركز أو شهيد أو تخصص أو سؤال، وسأستجيب فوراً.</div>`;
      return;
    }
    box.innerHTML = HIST.map((m) => `
      <div class="v116-msg ${m.role === "u" ? "u" : "b"}">
        <div class="v116-mtxt">${esc(m.text)}</div>
        ${m.meta ? `<div class="v116-meta">${esc(m.meta)}</div>` : ""}
      </div>`).join("");
    box.scrollTop = box.scrollHeight;
  }

  async function askGamma(rawText) {
    const q = String(rawText || "").trim();
    if (!q) return;
    addChatBubble("u", q, "أنت");
    setOrbState("thinking");

    let reply = "";
    let aiSource = "local";
    let aiModel = "";
    try {
      if (window.gammaV130AI && typeof window.gammaV130AI.ask === "function") {
        const res = await window.gammaV130AI.ask(q, HIST);
        reply = (res && res.text) ? String(res.text).trim() : "";
        aiSource = (res && res.source) || "local";
        aiModel = (res && res.model) || "";
      } else if (typeof window.v95SovereignAnswer === "function") {
        reply = window.v95SovereignAnswer(q) || "";
      }
      if (!reply && typeof window.handleVoiceEmployeeCommand === "function") {
        await window.handleVoiceEmployeeCommand(q);
        reply = (document.getElementById("voice-emp-text")?.textContent || "").trim();
      }
    } catch (_) {}

    if (!reply) {
      reply = `سمعتك يا خالد: «${q}». لم أجد سجلاً مطابقاً تماماً، لكن يمكنك ذكر اسم المركز أو الشهيد أو التخصص أو القوانين أو نماذج المراسلات وسأبحث لك فوراً.`;
    }

    const srcBadge = aiSource === "cloud"
      ? `🧠 ذكاء حقيقي (${String(aiModel).split("/").pop() || "AI"})`
      : "⚡ محلي فوري";
    const who = `${CFG.gender === "female" ? "👩" : "👨"} ${PERSONAS[CFG.persona]?.name || "الزميل"} · ${srcBadge} · V130`;
    addChatBubble("b", reply, who);

    // Sync with main screen text box too
    const legacyEl = document.getElementById("voice-emp-text");
    if (legacyEl) legacyEl.textContent = reply;

    if (CFG.autoSpeak !== false) {
      const spoken = reply.split("\n").slice(0, 4).join(". ");
      speak(spoken);
    } else {
      setOrbState("idle");
    }
  }

  function startListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      addChatBubble("b", "المتصفح الحالي لا يدعم الإدخال الصوتي المباشر؛ يمكنك الكتابة أو استخدام Google Chrome.", "تنبيه");
      return;
    }
    stopSpeaking();
    const rec = new SR();
    rec.lang = "ar-DZ";
    rec.interimResults = false;
    setOrbState("listening");
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || "";
      if (transcript.trim()) askGamma(transcript.trim());
      else setOrbState("idle");
    };
    rec.onerror = () => {
      setOrbState("idle", "لم ألتقط الصوت بوضوح — أعد المحاولة");
    };
    rec.onend = () => {
      if (VOICE_STATE === "listening") setOrbState("idle");
    };
    try { rec.start(); } catch (_) { setOrbState("idle"); }
  }

  function renderVoiceSelectors() {
    const sel = document.getElementById("v116-voice-select");
    const info = document.getElementById("v116-voice-info");
    if (!sel) return;
    loadVoices();
    sel.innerHTML = ALL_VOICES.length
      ? ALL_VOICES.map((v) => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join("")
      : `<option value="">صوت الجهاز الافتراضي</option>`;
    const picked = pickVoice(CFG.persona, CFG.gender);
    if (picked) sel.value = picked.name;
    if (info) {
      info.textContent = ALL_VOICES.length
        ? `تم رصد ${ALL_VOICES.length} صوتاً (${AR_VOICES.length} عربي) · المختار حالياً: ${picked ? picked.name : "افتراضي"}`
        : "ملاحظة: اضغط اختبار لتحميل أصوات الجهاز، أو اربط خادم Edge-TTS لأصوات عصبية فائقة الواقعية.";
    }
  }

  function injectStudioUI() {
    if (document.getElementById("v116-fab")) return;
    const style = document.createElement("style");
    style.textContent = `
      #v116-fab{position:fixed;right:14px;bottom:74px;z-index:99986;display:flex;align-items:center;gap:8px;background:linear-gradient(135deg,#0f172a,#060911);color:#f5d694;border:1px solid rgba(229,184,105,.55);border-radius:999px;padding:10px 16px;font:700 12.5px Tahoma,system-ui,sans-serif;cursor:pointer;box-shadow:0 12px 32px rgba(0,0,0,.55),0 0 18px rgba(229,184,105,.18);transition:transform .2s}
      #v116-fab:hover{transform:translateY(-2px);border-color:#f5d694}
      #v116-fab .dot{width:9px;height:9px;border-radius:50%;background:#e5b869;box-shadow:0 0 10px #e5b869;animation:v116p 2s infinite}
      @keyframes v116p{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.35);opacity:.6}}
      #v116-studio-modal{position:fixed;inset:0;z-index:99999;background:radial-gradient(circle at 50% 15%,rgba(229,184,105,.12),rgba(2,6,23,.92) 55%);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:10px;direction:rtl;font-family:Tahoma,system-ui,sans-serif}
      #v116-studio{width:min(560px,100%);height:min(92vh,760px);background:linear-gradient(180deg,#0c1322,#060911);border:1px solid rgba(229,184,105,.38);border-radius:24px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.75)}
      .v116-hdr{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.08)}
      .v116-hdr b{color:#f5d694;font-size:15px}
      .v116-hdr small{display:block;color:#94a3b8;font-size:10.5px}
      .v116-hero{display:flex;flex-direction:column;align-items:center;padding:14px 14px 8px;background:radial-gradient(circle at 50% 40%,rgba(229,184,105,.11),transparent 68%)}
      #v116-orb{width:76px;height:76px;border-radius:50%;position:relative;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 35% 30%,#f5d694,#c9943d 48%,#1e1b18 100%);box-shadow:0 0 28px rgba(229,184,105,.38);cursor:pointer;transition:transform .25s}
      #v116-orb[data-state="listening"]{animation:v116listen 1.1s infinite;box-shadow:0 0 42px rgba(245,214,148,.75)}
      #v116-orb[data-state="thinking"]{animation:v116spin 1.8s linear infinite}
      #v116-orb[data-state="speaking"]{animation:v116speak .7s ease-in-out infinite alternate}
      @keyframes v116listen{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
      @keyframes v116spin{0%{filter:hue-rotate(0deg)}100%{filter:hue-rotate(25deg)}}
      @keyframes v116speak{0%{transform:scale(.97);box-shadow:0 0 24px rgba(229,184,105,.45)}100%{transform:scale(1.09);box-shadow:0 0 46px rgba(245,214,148,.85)}}
      .v116-bars{display:flex;gap:4px;align-items:center;height:28px}
      .v116-bars span{width:4px;height:10px;border-radius:4px;background:#060911}
      #v116-orb[data-state="speaking"] .v116-bars span{animation:v116bar .45s infinite alternate}
      #v116-orb[data-state="speaking"] .v116-bars span:nth-child(2){animation-delay:.12s}
      #v116-orb[data-state="speaking"] .v116-bars span:nth-child(3){animation-delay:.24s}
      #v116-orb[data-state="speaking"] .v116-bars span:nth-child(4){animation-delay:.08s}
      @keyframes v116bar{from{height:6px}to{height:24px}}
      #v116-orb-state{margin-top:8px;font-size:11.5px;color:#f5d694;font-weight:700}
      .v116-gender{display:flex;gap:6px;margin-top:8px;background:#060911;padding:3px;border-radius:999px;border:1px solid rgba(255,255,255,.1)}
      .v116-gender button{border:none;border-radius:999px;padding:5px 14px;font:700 11.5px inherit;cursor:pointer;background:transparent;color:#94a3b8}
      .v116-gender button.on{background:#e5b869;color:#060911}
      .v116-personas{display:flex;gap:5px;flex-wrap:wrap;justify-content:center;padding:8px 12px 4px}
      .v116-chip{background:#111a2e;color:#cbd5e1;border:1px solid rgba(255,255,255,.09);border-radius:999px;padding:5px 10px;font:700 11px inherit;cursor:pointer}
      .v116-chip.on{background:rgba(229,184,105,.18);color:#f5d694;border-color:#e5b869}
      #v116-chat{flex:1;overflow-y:auto;padding:10px 14px;display:flex;flex-direction:column;gap:8px}
      .v116-empty{color:#94a3b8;font-size:12px;text-align:center;margin:auto 0;padding:18px;line-height:1.8}
      .v116-msg{max-width:86%;padding:9px 13px;border-radius:14px;font-size:12.5px;line-height:1.65;white-space:pre-wrap}
      .v116-msg.u{align-self:flex-start;background:linear-gradient(135deg,#e5b869,#d49f47);color:#060911;font-weight:700;border-bottom-right-radius:4px}
      .v116-msg.b{align-self:flex-end;background:#131f35;color:#f1f5f9;border:1px solid rgba(255,255,255,.08);border-bottom-left-radius:4px}
      .v116-meta{font-size:9.5px;opacity:.7;margin-top:4px}
      .v116-quick{display:flex;gap:5px;overflow-x:auto;padding:6px 12px;border-top:1px solid rgba(255,255,255,.06)}
      .v116-quick button{white-space:nowrap;background:#0f172a;color:#e5b869;border:1px solid rgba(229,184,105,.25);border-radius:999px;padding:4px 10px;font:700 10.5px inherit;cursor:pointer}
      .v116-bar{display:flex;gap:6px;padding:10px 12px;border-top:1px solid rgba(255,255,255,.08);background:#070c17}
      .v116-bar input{flex:1;min-width:0;background:#0f172a;color:#f1f5f9;border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:10px 14px;font:13px inherit;outline:none}
      .v116-bar input:focus{border-color:#e5b869}
      .v116-btn{background:#e5b869;color:#060911;border:none;border-radius:999px;padding:8px 13px;font:800 12px inherit;cursor:pointer}
      .v116-btn.alt{background:#162238;color:#f5d694;border:1px solid rgba(229,184,105,.35)}
      #v116-settings{display:none;padding:10px 14px;background:#09101f;border-top:1px solid rgba(229,184,105,.2);font-size:11px;color:#cbd5e1}
      #v116-settings select,#v116-settings input[type=text]{width:100%;background:#060911;color:#f1f5f9;border:1px solid #1e293b;border-radius:8px;padding:6px;margin-top:4px;font-family:inherit;font-size:11px}
    `;
    document.head.appendChild(style);

    const fab = document.createElement("button");
    fab.id = "v116-fab";
    fab.type = "button";
    fab.innerHTML = `<span class="dot"></span><span>🎙️ استوديو غاما · V130</span>`;
    fab.onclick = () => {
      const m = document.getElementById("v116-studio-modal");
      if (m) { m.style.display = "flex"; renderChat(); renderVoiceSelectors(); }
    };
    document.body.appendChild(fab);

    const modal = document.createElement("div");
    modal.id = "v116-studio-modal";
    modal.innerHTML = `
      <div id="v116-studio">
        <div class="v116-hdr">
          <div>
            <b>✦ غاما — الاستوديو الصوتي الفائق · V130</b>
            <small>استجابة فورية لكل عبارة · صوت رجل/امرأة · فصحى نقية</small>
          </div>
          <div style="display:flex;gap:5px">
            <button type="button" class="v116-btn alt" id="v116-toggle-cfg" title="إعدادات الصوت">⚙️</button>
            <button type="button" class="v116-btn alt" id="v116-close">إغلاق</button>
          </div>
        </div>
        <div class="v116-hero">
          <div id="v116-orb" data-state="idle" title="اضغط للتحدث">
            <div class="v116-bars"><span></span><span></span><span></span><span></span></div>
          </div>
          <div id="v116-orb-state">جاهز للاستماع إليك يا خالد</div>
          <div class="v116-gender">
            <button type="button" data-g="male" class="${CFG.gender === "male" ? "on" : ""}">👨 رجل</button>
            <button type="button" data-g="female" class="${CFG.gender === "female" ? "on" : ""}">👩 امرأة</button>
          </div>
        </div>
        <div class="v116-personas">
          ${Object.entries(PERSONAS).map(([k, p]) => `<button type="button" class="v116-chip ${CFG.persona === k ? "on" : ""}" data-p="${k}">${p.emoji} ${p.name}</button>`).join("")}
        </div>
        <div id="v116-chat"></div>
        <div class="v116-quick">
          <button type="button" data-q="حمداني عدة">حمداني عدة</button>
          <button type="button" data-q="واد ليلي">واد ليلي</button>
          <button type="button" data-q="كم نموذج للمراسلات">نماذج المراسلات</button>
          <button type="button" data-q="مراكز ومعاهد تيارت">مراكز تيارت</button>
          <button type="button" data-q="القوانين الرسمية">القوانين الرسمية</button>
          <button type="button" data-q="BTS">تخصصات BTS</button>
          <button type="button" data-q="ذاكرة القطاع">ذاكرة القطاع</button>
          <button type="button" data-q="خطة الأسبوع">خطة الأسبوع</button>
        </div>
        <div id="v116-settings">
          <label style="margin-bottom:6px">محرك الذكاء:
            <select id="v116-ai-mode">
              <option value="cloud">🧠 ذكاء سحابي حقيقي (Puter AI · بدون مفتاح API)</option>
              <option value="local">⚡ محلي فوري (بدون إنترنت)</option>
            </select>
          </label>
          <label style="margin-bottom:6px">النموذج الذكي:
            <select id="v116-ai-model"></select>
          </label>
          <div style="display:flex;gap:6px;margin-bottom:8px;align-items:center">
            <button type="button" class="v116-btn" id="v116-puter-login" style="font-size:11px;padding:6px 10px">🔐 تفعيل / تسجيل دخول Puter AI</button>
            <span id="v116-ai-status" style="font-size:10px;color:#94a3b8"></span>
          </div>
          <label>الصوت المثبّت على الجهاز:
            <select id="v116-voice-select"></select>
          </label>
          <div id="v116-voice-info" style="font-size:10px;color:#94a3b8;margin:4px 0 6px"></div>
          <label>خادم Edge-TTS عصبي حقيقي (اختياري):
            <input type="text" id="v116-edge-url" placeholder="مثال: http://localhost:5000/tts" value="${esc(CFG.edgeUrl || "")}">
          </label>
          <div style="display:flex;gap:6px;margin-top:8px">
            <button type="button" class="v116-btn" id="v116-test-voice">🔊 اختبار الصوت</button>
            <button type="button" class="v116-btn alt" id="v116-stop-voice">⏹ إيقاف</button>
            <button type="button" class="v116-btn alt" id="v116-clear-chat">مسح المحادثة</button>
          </div>
        </div>
        <div class="v116-bar">
          <button type="button" class="v116-btn alt" id="v116-mic" title="تحدّث">🎤</button>
          <input type="text" id="v116-in" placeholder="اكتب أي اسم أو سؤال (مثال: حمداني عدة)...">
          <button type="button" class="v116-btn" id="v116-send">إرسال</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    modal.onclick = (e) => { if (e.target === modal) modal.style.display = "none"; };
    modal.querySelector("#v116-close").onclick = () => { modal.style.display = "none"; };
    modal.querySelector("#v116-orb").onclick = startListening;
    modal.querySelector("#v116-mic").onclick = startListening;
    modal.querySelector("#v116-stop-voice").onclick = stopSpeaking;
    modal.querySelector("#v116-clear-chat").onclick = () => { HIST = []; saveHist(); renderChat(); };
    const syncAISettingsUI = () => {
      if (!window.gammaV130AI) return;
      const acfg = window.gammaV130AI.getConfig();
      const modeEl = modal.querySelector("#v116-ai-mode");
      const modelEl = modal.querySelector("#v116-ai-model");
      const statusEl = modal.querySelector("#v116-ai-status");
      if (modeEl) modeEl.value = acfg.mode || "cloud";
      if (modelEl && !modelEl.options.length) {
        modelEl.innerHTML = window.gammaV130AI.getModels()
          .map(m => `<option value="${m.id}">${m.label}</option>`).join("");
      }
      if (modelEl) modelEl.value = acfg.model || "google/gemini-3.8-flash";
      if (statusEl) {
        if (!window.gammaV130AI.hasPuter()) statusEl.textContent = "غير متصل حالياً";
        else statusEl.textContent = window.gammaV130AI.isSignedIn() ? "✅ متصل وجاهز" : "اضغط تفعيل عند الحاجة";
      }
    };
    modal.querySelector("#v116-toggle-cfg").onclick = () => {
      const s = modal.querySelector("#v116-settings");
      s.style.display = s.style.display === "block" ? "none" : "block";
      if (s.style.display === "block") { renderVoiceSelectors(); syncAISettingsUI(); }
    };
    const aiModeEl = modal.querySelector("#v116-ai-mode");
    if (aiModeEl) aiModeEl.onchange = (e) => {
      window.gammaV130AI?.setConfig({ mode: e.target.value });
      syncAISettingsUI();
    };
    const aiModelEl = modal.querySelector("#v116-ai-model");
    if (aiModelEl) aiModelEl.onchange = (e) => {
      window.gammaV130AI?.setConfig({ model: e.target.value });
      syncAISettingsUI();
    };
    const puterBtn = modal.querySelector("#v116-puter-login");
    if (puterBtn) puterBtn.onclick = async () => {
      try {
        await window.gammaV130AI?.signIn();
        syncAISettingsUI();
        addChatBubble("b", "تم تفعيل الذكاء السحابي الحقيقي (Puter AI) بنجاح يا خالد. اسألني أي شيء بحرية!", "🧠 V130");
      } catch (err) {
        addChatBubble("b", "تعذر فتح نافذة تسجيل الدخول إلى Puter حالياً: " + (err?.message || "تحقق من الاتصال"), "تنبيه");
      }
    };
    modal.querySelector("#v116-voice-select").onchange = (e) => {
      CFG.voiceMap[`${CFG.gender}:${CFG.persona}`] = e.target.value;
      saveCfg();
    };
    modal.querySelector("#v116-edge-url").onchange = (e) => { CFG.edgeUrl = e.target.value.trim(); saveCfg(); };
    modal.querySelector("#v116-test-voice").onclick = () => {
      speak(CFG.gender === "female"
        ? "أهلاً بك يا خالد. أنا المتحدّثة الصوتية الجديدة داخل النسخة مئة وستة عشر."
        : "أهلاً بك يا خالد. أنا المتحدّث الصوتي الجديد داخل النسخة مئة وستة عشر.");
    };
    modal.querySelectorAll(".v116-gender button").forEach((b) => {
      b.onclick = () => {
        CFG.gender = b.getAttribute("data-g");
        saveCfg();
        modal.querySelectorAll(".v116-gender button").forEach((x) => x.classList.toggle("on", x === b));
        renderVoiceSelectors();
        speak(CFG.gender === "female" ? "تم التبديل إلى الصوت النسائي." : "تم التبديل إلى الصوت الرجالي.");
      };
    });
    modal.querySelectorAll(".v116-chip").forEach((c) => {
      c.onclick = () => {
        CFG.persona = c.getAttribute("data-p");
        saveCfg();
        modal.querySelectorAll(".v116-chip").forEach((x) => x.classList.toggle("on", x === c));
        renderVoiceSelectors();
        setOrbState("idle");
      };
    });
    modal.querySelectorAll(".v116-quick button").forEach((qBtn) => {
      qBtn.onclick = () => askGamma(qBtn.getAttribute("data-q"));
    });
    const send = () => {
      const inp = modal.querySelector("#v116-in");
      const v = inp.value.trim();
      if (!v) return;
      inp.value = "";
      askGamma(v);
    };
    modal.querySelector("#v116-send").onclick = send;
    modal.querySelector("#v116-in").onkeydown = (e) => { if (e.key === "Enter") send(); };
  }

  // Expose unified API for brain integration
  window.v116VoiceStudio = Object.freeze({
    speak,
    stop: stopSpeaking,
    ask: askGamma,
    setGender: (g) => { if (g === "male" || g === "female") { CFG.gender = g; saveCfg(); } },
    setPersona: (p) => { if (PERSONAS[p]) { CFG.persona = p; saveCfg(); } },
    cleanName: cleanSpeechText,
    open: () => {
      const m = document.getElementById("v116-studio-modal");
      if (m) { m.style.display = "flex"; renderChat(); renderVoiceSelectors(); }
    },
  });
  // Backwards alias so existing brain calls work seamlessly
  window.v115HumanVoice = window.v116VoiceStudio;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectStudioUI, { once: true });
  } else {
    injectStudioUI();
  }
})();
