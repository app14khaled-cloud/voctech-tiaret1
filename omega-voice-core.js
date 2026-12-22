/* GAMMA OMEGA — single voice arbitration layer
 * Prevents concurrent recognition sessions and overlapping speech output.
 * It does not improve ASR language-model intelligence; it fixes audio collisions.
 */
(function () {
  'use strict';
  if (window.__OMEGA_VOICE_CORE__) return;
  const core = window.__OMEGA_VOICE_CORE__ = {
    version: '128.1', recognition: null, speaking: false, sequence: 0,
    lastText: '', lastError: '', state: 'idle',
    stopRecognition(reason) {
      const r = this.recognition; this.recognition = null;
      if (r) { try { r.__omegaStarting = false; r.stop(); } catch (_) { try { r.abort(); } catch (_) {} } }
      this.state = this.speaking ? 'speaking' : 'idle';
      return reason || 'stopped';
    },
    stopSpeech() {
      this.sequence++; this.speaking = false;
      try { nativeCancel.call(synth); } catch (_) {}
      this.state = this.recognition ? 'listening' : 'idle';
    },
    status() { return {version:this.version,state:this.state,recognition:!!this.recognition,speaking:this.speaking,lastError:this.lastError}; }
  };

  const synth = window.speechSynthesis;
  if (synth && window.SpeechSynthesisUtterance) {
    const nativeSpeak = synth.speak.bind(synth);
    const nativeCancel = synth.cancel.bind(synth);
    const nativePause = synth.pause.bind(synth);
    const nativeResume = synth.resume.bind(synth);
    // Existing legacy functions may call cancel() before every speak(). Keep that
    // behavior, but serialize the actual utterance and invalidate older callbacks.
    synth.cancel = function () { core.stopSpeech(); };
    synth.pause = function () { try { nativePause(); } catch (_) {} };
    synth.resume = function () { try { nativeResume(); } catch (_) {} };
    synth.speak = function (utterance) {
      if (!(utterance instanceof SpeechSynthesisUtterance)) return nativeSpeak(utterance);
      const ticket = ++core.sequence;
      try { nativeCancel(); } catch (_) {}
      core.speaking = true; core.state = 'speaking';
      const priorEnd = utterance.onend, priorError = utterance.onerror;
      utterance.onend = function (event) {
        if (ticket === core.sequence) { core.speaking = false; core.state = core.recognition ? 'listening' : 'idle'; }
        if (typeof priorEnd === 'function') priorEnd.call(this, event);
      };
      utterance.onerror = function (event) {
        if (ticket === core.sequence) { core.speaking = false; core.lastError = event && event.error || 'speech-error'; core.state = core.recognition ? 'listening' : 'idle'; }
        if (typeof priorError === 'function') priorError.call(this, event);
      };
      core.lastText = utterance.text || '';
      // Small gap after cancel avoids Chrome/Android queue race conditions.
      setTimeout(() => { if (ticket === core.sequence) { try { nativeSpeak(utterance); } catch (e) { core.speaking = false; core.lastError = String(e); core.state = 'idle'; } } }, 90);
    };
  }

  // Wrap browser recognition constructors so only one microphone session can run.
  const NativeRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (NativeRecognition) {
    function OmegaRecognition(...args) {
      const rec = new NativeRecognition(...args);
      const nativeStart = rec.start.bind(rec);
      const nativeStop = rec.stop.bind(rec);
      const nativeAbort = rec.abort.bind(rec);
      rec.start = function (...startArgs) {
        if (core.recognition && core.recognition !== rec) core.stopRecognition('replaced');
        if (core.speaking) core.stopSpeech();
        core.recognition = rec; core.state = 'listening'; rec.__omegaStarting = true;
        const clean = () => { if (core.recognition === rec) core.recognition = null; rec.__omegaStarting = false; core.state = core.speaking ? 'speaking' : 'idle'; };
        rec.addEventListener('end', clean, {once:true});
        rec.addEventListener('error', e => { core.lastError = e && e.error || 'recognition-error'; }, {once:true});
        try { return nativeStart(...startArgs); } catch (e) { clean(); throw e; }
      };
      rec.stop = function () { if (core.recognition === rec) core.recognition = null; core.state = core.speaking ? 'speaking' : 'idle'; return nativeStop(); };
      rec.abort = function () { if (core.recognition === rec) core.recognition = null; core.state = core.speaking ? 'speaking' : 'idle'; return nativeAbort(); };
      return rec;
    }
    OmegaRecognition.prototype = NativeRecognition.prototype;
    try { Object.setPrototypeOf(OmegaRecognition, NativeRecognition); } catch (_) {}
    window.SpeechRecognition = OmegaRecognition;
    window.webkitSpeechRecognition = OmegaRecognition;
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) { core.stopRecognition('hidden'); core.stopSpeech(); } });
  window.addEventListener('pagehide', () => { core.stopRecognition('pagehide'); core.stopSpeech(); });
})();
