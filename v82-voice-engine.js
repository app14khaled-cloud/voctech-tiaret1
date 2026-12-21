/* Gamma V82 Smart Arabic Voice Engine — Local MSA Voice OR Instant Online Arabic Audio Fallback */
(() => {
  "use strict";
  const MODE_KEY = "voctech_v82_tts_mode"; // 'auto' | 'online' | 'local'
  let currentAudio = null;
  let audioQueue = [];
  let audioCancelled = false;

  function cleanArabicSpeech(text) {
    return String(text || "")
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, "")
      .replace(/[`*_#<>|[\]{}]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function chunkText(text, maxLen = 155) {
    const clean = cleanArabicSpeech(text);
    if (!clean) return [];
    const parts = clean.split(/(?<=[.!؟،؛:])\s+/);
    const chunks = [];
    let cur = "";
    for (const p of parts) {
      if (!p) continue;
      if ((cur + " " + p).trim().length <= maxLen) {
        cur = (cur + " " + p).trim();
      } else {
        if (cur) chunks.push(cur);
        if (p.length <= maxLen) {
          cur = p;
        } else {
          const words = p.split(/\s+/);
          let wCur = "";
          for (const w of words) {
            if ((wCur + " " + w).trim().length <= maxLen) wCur = (wCur + " " + w).trim();
            else { if (wCur) chunks.push(wCur); wCur = w; }
          }
          cur = wCur;
        }
      }
    }
    if (cur) chunks.push(cur);
    return chunks;
  }

  function findBestLocalArabicVoice() {
    if (typeof speechSynthesis === "undefined") return null;
    const voices = speechSynthesis.getVoices() || [];
    const arVoices = voices.filter(v => {
      const l = (v.lang || "").toLowerCase();
      return l === "ar" || l.startsWith("ar-");
    });
    if (!arVoices.length) return null;
    // Prefer clear Modern Standard Arabic / Saudi / Egypt / UAE over regional dialect voices
    const prefs = ["ar-sa", "ar-eg", "ar-ae", "ar-jo", "ar-001", "ar"];
    for (const p of prefs) {
      const hit = arVoices.find(v => (v.lang || "").toLowerCase() === p);
      if (hit) return hit;
    }
    return arVoices[0];
  }

  function stopAllSpeech() {
    audioCancelled = true;
    audioQueue = [];
    try { if (currentAudio) { currentAudio.pause(); currentAudio.src = ""; currentAudio = null; } } catch (_) {}
    try { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); } catch (_) {}
  }

  function playOnlineArabicChunks(chunks, onDone) {
    audioCancelled = false;
    audioQueue = [...chunks];

    const playNext = () => {
      if (audioCancelled || !audioQueue.length) {
        currentAudio = null;
        if (typeof onDone === "function" && !audioCancelled) onDone();
        return;
      }
      const part = audioQueue.shift();
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=ar&client=tw-ob&q=${encodeURIComponent(part)}`;
      const a = new Audio(url);
      a.referrerPolicy = "no-referrer";
      a.playbackRate = 1.0;
      currentAudio = a;
      a.onended = () => setTimeout(playNext, 80);
      a.onerror = () => {
        console.warn("[V82 TTS] Online Arabic audio stream blocked or offline.");
        currentAudio = null;
        const el = document.getElementById("voice-emp-text");
        if (el && el.textContent && !el.textContent.includes("ثبّت حزمة الصوت")) {
          el.textContent = "🔊 لتفعيل الصوت أوفلاين بدون إنترنت، ثبّت حزمة الصوت العربي من إعدادات أندرويد (تحويل النص إلى كلام).";
        }
      };
      a.play().catch(() => {
        console.warn("[V82 TTS] Autoplay blocked — user gesture needed.");
      });
    };
    playNext();
  }

  function speakLocalChunks(chunks, voice, onDone) {
    let idx = 0;
    const next = () => {
      if (audioCancelled || idx >= chunks.length) {
        if (typeof onDone === "function" && !audioCancelled) onDone();
        return;
      }
      const u = new SpeechSynthesisUtterance(chunks[idx++]);
      u.voice = voice;
      u.lang = voice.lang || "ar-SA";
      u.rate = 0.98;
      u.pitch = 1.0;
      u.onend = () => setTimeout(next, 60);
      u.onerror = () => next();
      speechSynthesis.speak(u);
    };
    next();
  }

  function v82Speak(text, thenListen) {
    const el = document.getElementById("voice-emp-text");
    const display = String(text || "").trim();
    if (el) { el.textContent = display; el.title = display; }

    const chunks = chunkText(display);
    if (!chunks.length) return;

    stopAllSpeech();
    audioCancelled = false;

    const afterDone = () => {
      if (thenListen && typeof toggleVoiceEmployeeListen === "function") {
        setTimeout(() => toggleVoiceEmployeeListen(), 350);
      }
    };

    const mode = localStorage.getItem(MODE_KEY) || "auto";
    const localVoice = findBestLocalArabicVoice();

    if (mode === "online") {
      playOnlineArabicChunks(chunks, afterDone);
    } else if (mode === "local") {
      if (localVoice) {
        speakLocalChunks(chunks, localVoice, afterDone);
      } else if (el) {
        el.textContent = "⚠️ الصوت العربي المحلي غير مثبّت. بدّل إلى «تلقائي / سحابي» أو ثبّت حزمة العربية في إعدادات هاتفك.";
      }
    } else {
      // 'auto': prefer local Arabic voice if installed; otherwise stream pure Arabic audio automatically!
      if (localVoice) {
        speakLocalChunks(chunks, localVoice, afterDone);
      } else {
        playOnlineArabicChunks(chunks, afterDone);
      }
    }
  }

  window.v82StopVoice = stopAllSpeech;
  window.v82TestArabicVoice = () => {
    v82Speak("مرحباً خالد، أنا غاما، دماغ النظام. الصوت العربي الفصيح يعمل الآن بوضوح تام.", false);
  };
  window.v82SetTtsMode = (mode) => {
    localStorage.setItem(MODE_KEY, mode);
    window.v82TestArabicVoice();
  };

  // Override voiceEmpSay cleanly once page scripts finish loading
  const installOverride = () => {
    window.voiceEmpSay = v82Speak;
    // Also inject a crisp one-tap Voice Test & Mode control inside V56 voice settings modal
    if (typeof window.openV56VoiceSettingsModal === "function" && !window.__v82SettingsHooked) {
      window.__v82SettingsHooked = true;
      const origModal = window.openV56VoiceSettingsModal;
      window.openV56VoiceSettingsModal = function () {
        origModal();
        setTimeout(() => {
          const modal = document.getElementById("v56-voice-modal") || document.querySelector("[id*='voice'][id*='modal']");
          if (modal && !modal.querySelector("#v82-voice-panel")) {
            const inner = modal.querySelector(".space-y-3, .p-4, .p-5") || modal.firstElementChild;
            if (inner) {
              const mode = localStorage.getItem(MODE_KEY) || "auto";
              inner.insertAdjacentHTML("afterbegin", `
                <div id="v82-voice-panel" class="rounded-2xl bg-[#0e1627] border border-[#e5b869]/45 p-3 space-y-2 text-right text-xs" dir="rtl">
                  <div class="font-extrabold text-[#e5b869]">🔊 محرّك الصوت العربي الذكي (V82)</div>
                  <div class="text-[10.5px] text-slate-300 leading-5">إذا لم تكن حزمة العربية مثبّتة على هاتفك، يشغّل «غاما» تلقائياً صوتاً عربياً فصيحاً مباشراً عبر الإنترنت (دون لهجة هندية ودون الحاجة لتثبيت ملفات).</div>
                  <div class="flex flex-wrap gap-1.5">
                    <button type="button" onclick="v82SetTtsMode('auto')" class="px-2.5 py-1 rounded-lg ${mode==='auto'?'bg-[#e5b869] text-[#070b14] font-extrabold':'bg-white/10 text-slate-200'} text-[10.5px]">تلقائي (ذكي)</button>
                    <button type="button" onclick="v82SetTtsMode('online')" class="px-2.5 py-1 rounded-lg ${mode==='online'?'bg-[#e5b869] text-[#070b14] font-extrabold':'bg-white/10 text-slate-200'} text-[10.5px]">سحابي فصيح دائماً</button>
                    <button type="button" onclick="v82SetTtsMode('local')" class="px-2.5 py-1 rounded-lg ${mode==='local'?'bg-[#e5b869] text-[#070b14] font-extrabold':'bg-white/10 text-slate-200'} text-[10.5px]">محلي فقط (أوفلاين)</button>
                    <button type="button" onclick="v82TestArabicVoice()" class="px-3 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/45 text-emerald-100 font-bold text-[10.5px]">▶ تجربة الصوت الآن</button>
                    <button type="button" onclick="v82StopVoice()" class="px-2.5 py-1 rounded-lg bg-rose-500/25 text-rose-200 font-bold text-[10.5px]">■ إيقاف</button>
                  </div>
                </div>
              `);
            }
          }
        }, 60);
      };
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(installOverride, 120));
  } else {
    setTimeout(installOverride, 120);
  }
})();
