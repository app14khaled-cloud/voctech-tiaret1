(function () {
  const VOICE_CAP = 40;
  let lexicon = null;
  let recognition = null;
  let isListening = false;
  let pendingDraft = null;

  const ARABIC_DIGITS = {
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9'
  };

  function normalizeDigitsAndText(raw) {
    let text = String(raw || '').replace(/[٠-٩]/g, d => ARABIC_DIGITS[d] || d);
    text = text
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim();
    return text;
  }

  function extractHours(text) {
    const m = text.match(/(\d{1,3})\s*(ساعة|ساعات|سوايع|سا|h|heures)?/i);
    if (!m) return null;
    const val = Number(m[1]);
    return Number.isFinite(val) ? val : null;
  }

  function detectDept(text) {
    const t = text.toLowerCase();
    if (/تمهين|apprenti/.test(t)) return 'التمهين';
    if (/رقمن|منص|حساب|compte/.test(t)) return 'الرقمنة';
    return 'تكوين حضوري';
  }

  function extractUrl(text) {
    const m = text.match(/https?:\/\/\S+/i);
    return m ? m[0] : '';
  }

  function applyAliases(text) {
    let out = text;
    const aliases = lexicon?.phonetic_aliases || {};
    for (const [canonical, variants] of Object.entries(aliases)) {
      for (const v of variants) {
        const re = new RegExp(v.replace(/[.*+?^${}()|[\]\]/g, '\$&'), 'gi');
        out = out.replace(re, canonical);
      }
    }
    return out;
  }

  function parseDialectUtterance(rawText) {
    const cleaned = applyAliases(normalizeDigitsAndText(rawText));
    const hours = extractHours(cleaned);
    const dept = detectDept(cleaned);
    const proof = extractUrl(rawText);

    let inst = '';
    const instMatch = cleaned.match(/(?:مؤسسه|مركز|معهد|مديريه)\s+([^،,
]+?)(?=\s+(?:مؤطر|مكون|استاذ|سوايع|ساعات|\d|$))/i);
    if (instMatch) inst = instMatch[1].trim();

    let trainer = '';
    const trMatch = cleaned.match(/(?:مؤطر|مكون|استاذ|formateur)\s+([^،,
]+?)(?=\s+(?:سوايع|ساعات|\d|$))/i);
    if (trMatch) trainer = trMatch[1].trim();

    const matchedRules = (lexicon?.normalization_rules || [])
      .filter(r => new RegExp(r.pattern, 'i').test(rawText))
      .map(r => r.label);

    return {
      raw: rawText,
      normalized: cleaned,
      dept,
      hours: hours ?? 0,
      inst: inst || (document.getElementById('fInst')?.value || 'مؤسسة الشلف'),
      trainer: trainer || (document.getElementById('fTrainer')?.value || 'مؤطر صوتي'),
      proof,
      matchedRules,
      overCap: (hours ?? 0) > VOICE_CAP
    };
  }

  function speakArabic(message) {
    try {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(message);
      utter.lang = 'ar-DZ';
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  function setStatus(msg) {
    const el = document.getElementById('voiceStatus');
    if (el) el.textContent = msg;
  }

  function renderDraftPreview(draft) {
    pendingDraft = draft;
    const box = document.getElementById('voicePreview');
    if (!box) return;
    const pills = (draft.matchedRules || []).map(l => `<span class="voice-pill">${l}</span>`).join('');
    const capNote = draft.overCap ? '⚠️ تنبيه: تجاوز سقف 40 ساعة' : '✅ ضمن سقف 40 ساعة';
    box.innerHTML = `
      <div><strong>النص المطبّع:</strong> ${escapeVoice(draft.normalized)} ${pills}</div>
      <div class="voice-confirm-grid">
        <input id="vInst" value="${escapeVoice(draft.inst)}" placeholder="المؤسسة" />
        <select id="vDept">
          <option value="تكوين حضوري" ${draft.dept === 'تكوين حضوري' ? 'selected' : ''}>تكوين حضوري</option>
          <option value="التمهين" ${draft.dept === 'التمهين' ? 'selected' : ''}>التمهين</option>
          <option value="الرقمنة" ${draft.dept === 'الرقمنة' ? 'selected' : ''}>الرقمنة</option>
        </select>
        <input id="vTrainer" value="${escapeVoice(draft.trainer)}" placeholder="المؤطر" />
        <input id="vHours" type="number" value="${draft.hours}" placeholder="الساعات" />
        <input id="vProof" value="${escapeVoice(draft.proof)}" placeholder="رابط المحضر" />
      </div>
      <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <button type="button" class="primary" id="voiceApplyBtn">تأكيد وإضافة للجدول</button>
        <span style="font-size:12px;color:var(--gold);">${capNote}</span>
      </div>
    `;
    document.getElementById('voiceApplyBtn')?.addEventListener('click', applyDraftToForm);
  }

  function applyDraftToForm() {
    const inst = document.getElementById('vInst')?.value.trim();
    const dept = document.getElementById('vDept')?.value || 'التمهين';
    const trainer = document.getElementById('vTrainer')?.value.trim();
    const hours = document.getElementById('vHours')?.value || '0';
    const proof = document.getElementById('vProof')?.value.trim() || '';
    if (!inst || !trainer) return;

    const fInst = document.getElementById('fInst');
    const fDept = document.getElementById('fDept');
    const fTrainer = document.getElementById('fTrainer');
    const fHours = document.getElementById('fHours');
    const fProof = document.getElementById('fProof');
    if (fInst) fInst.value = inst;
    if (fDept) fDept.value = dept;
    if (fTrainer) fTrainer.value = trainer;
    if (fHours) fHours.value = hours;
    if (fProof) fProof.value = proof;

    document.getElementById('recordForm')?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    setStatus('تمت إضافة السجل الصوتي بعد التأكيد');
    speakArabic(`تم تسجيل ${hours} ساعة للمؤطر ${trainer}`);
  }

  function escapeVoice(s) {
    return String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function handleTranscript(text) {
    const draft = parseDialectUtterance(text);
    renderDraftPreview(draft);
    setStatus('تم تحليل اللهجة — راجع الحقول ثم أكّد');
    speakArabic(`تم رصد ${draft.hours} ساعة في مصلحة ${draft.dept}. يرجى التأكيد.`);
  }

  function toggleListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setStatus('المتصفح لا يدعم الإملاء المباشر — استخدم التحليل النصي/الدارج أدناه');
      const fallbackText = document.getElementById('voiceFallbackInput')?.value || '';
      if (fallbackText.trim()) handleTranscript(fallbackText);
      return;
    }
    if (isListening && recognition) {
      recognition.stop();
      isListening = false;
      setStatus('تم إيقاف الاستماع');
      return;
    }
    recognition = new SR();
    recognition.lang = 'ar-DZ';
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;
    recognition.onstart = () => {
      isListening = true;
      setStatus('جاري الاستماع (لهجات محلية + فرنسية)...');
    };
    recognition.onresult = (ev) => {
      const best = ev.results?.[0]?.[0]?.transcript || '';
      handleTranscript(best);
    };
    recognition.onerror = () => {
      setStatus('تعذر التقاط الصوت — أدخل العبارة يدوياً للتحليل');
    };
    recognition.onend = () => {
      isListening = false;
    };
    recognition.start();
  }

  async function initVoiceEngine() {
    try {
      const res = await fetch('./voice/dialect_lexicon.json');
      if (res.ok) lexicon = await res.json();
    } catch (_) {}

    const formSection = document.querySelector('main.container section.panel');
    if (!formSection || document.getElementById('voiceBar')) return;

    const bar = document.createElement('div');
    bar.id = 'voiceBar';
    bar.className = 'voice-bar';
    bar.innerHTML = `
      <button type="button" class="primary" id="voiceMicBtn">🎙️ إملاء صوتي (لهجات)</button>
      <input id="voiceFallbackInput" placeholder="أو اكتب عبارة بالدارجة/الفرنسية للتحليل (مثال: مؤسسة الشلف مؤطر كريم 42 سوايع تمهين)" style="flex:1;min-width:260px;" />
      <button type="button" class="secondary" id="voiceParseBtn">تحليل اللهجة</button>
      <span class="voice-status" id="voiceStatus">محرك اللهجات V90.1 جاهز</span>
      <div class="voice-preview" id="voicePreview">أدخل عبارة صوتية أو نصية باللهجة المحلية لاستخراج الحقول وتأكيدها قبل الحفظ.</div>
    `;
    formSection.appendChild(bar);

    document.getElementById('voiceMicBtn')?.addEventListener('click', toggleListening);
    document.getElementById('voiceParseBtn')?.addEventListener('click', () => {
      const txt = document.getElementById('voiceFallbackInput')?.value || '';
      if (txt.trim()) handleTranscript(txt);
    });
  }

  document.addEventListener('DOMContentLoaded', initVoiceEngine);
})();
