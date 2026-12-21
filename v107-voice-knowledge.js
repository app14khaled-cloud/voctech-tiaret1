/* VOCTECH V107 — Voice Knowledge: RNFC specialties + Tiaret offers
 * Works with the existing V82 speech engine and existing voice command pipeline.
 * Knowledge source: ./data/rnfc_takwin_catalog.json (bundled with the app).
 */
(() => {
  'use strict';
  const CATALOG_URL = './data/rnfc_takwin_catalog.json';
  let catalog = null;
  let loading = null;
  let originalHandler = null;

  const norm = value => String(value ?? '')
    .toLocaleLowerCase('ar')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  async function loadCatalog() {
    if (catalog) return catalog;
    if (!loading) loading = fetch(CATALOG_URL, { cache: 'no-cache' })
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(data => { catalog = data; return data; })
      .catch(err => { loading = null; throw err; });
    return loading;
  }

  function say(text) {
    if (typeof window.voiceEmpSay === 'function') window.voiceEmpSay(text, false);
    else {
      const el = document.getElementById('voice-emp-text');
      if (el) el.textContent = text;
    }
  }

  function isSpecialtyQuestion(raw) {
    const q = norm(raw);
    return /تخصص|تخصصات|شعبه|شعب|فرع|تكوين|مهنه|مهن|specialite|specialites|formation|branche|code/.test(q);
  }

  function getNationalMatches(data, query) {
    const q = norm(query);
    const all = Array.isArray(data.nationalSpecialties) ? data.nationalSpecialties : [];
    if (!q || /^(كل|جميع|قائمه|قائمة|التخصصات|الشعب)$/.test(q)) return all.slice(0, 8);
    const words = q.split(/\s+/).filter(w => w.length > 1);
    return all.map(item => {
      const hay = norm([item.ar, item.fr, item.code, item.br].join(' '));
      let score = hay.includes(q) ? 100 : 0;
      for (const w of words) if (hay.includes(w)) score += 10;
      return { item, score };
    }).filter(x => x.score > 0).sort((a,b) => b.score-a.score)
      .slice(0, 8).map(x => x.item);
  }

  function getTiaretMatches(data, query) {
    const q = norm(query);
    const all = Array.isArray(data.tiaretOffers) ? data.tiaretOffers : [];
    if (!q) return all.slice(0, 10);
    const words = q.split(/\s+/).filter(w => w.length > 1);
    return all.map(item => {
      const hay = norm([item.sa,item.sf,item.sc,item.in,item.it,item.br,item.m,item.c].join(' '));
      let score = hay.includes(q) ? 100 : 0;
      for (const w of words) if (hay.includes(w)) score += 10;
      return { item, score };
    }).filter(x => x.score > 0).sort((a,b) => b.score-a.score)
      .slice(0, 20).map(x => x.item);
  }

  function formatNational(items) {
    if (!items.length) return 'لم أجد تخصصاً مطابقاً في الفهرس الوطني المحمّل. جرّب الاسم بالعربية أو الفرنسية أو رمز التخصص.';
    return 'نتائج الفهرس الوطني للتخصصات:\n' + items.map((s,i) =>
      `${i+1}. ${s.ar || 'اسم غير متوفر'}${s.fr ? ' — ' + s.fr : ''}\nالرمز: ${s.code || 'غير متوفر'} | الشعبة: ${s.br || 'غير محددة'} | عروض: ${s.n ?? 'غير متوفر'} | ولايات: ${s.t ?? 'غير متوفر'}`
    ).join('\n\n');
  }

  function formatTiaret(items) {
    if (!items.length) return 'لم أجد عرضاً مطابقاً في بيانات عروض ولاية تيارت الموجودة في الحزمة.';
    const unique = [];
    const seen = new Set();
    for (const x of items) {
      const key = `${x.sa}|${x.in}`;
      if (!seen.has(key)) { seen.add(key); unique.push(x); }
    }
    return `وجدت ${unique.length} عرضاً مطابقاً في بيانات تيارت:\n` + unique.slice(0,8).map((x,i) =>
      `${i+1}. ${x.sa || 'تخصص غير محدد'}${x.sf ? ' ('+x.sf+')' : ''}\nالمؤسسة: ${x.in || 'غير محددة'}\nالنمط: ${x.m || 'غير محدد'} | الشهادة: ${x.cf || x.c || 'غير محددة'} | المستوى: ${x.l || 'غير محدد'}\nرمز التخصص: ${x.sc || 'غير متوفر'}`
    ).join('\n\n') + (unique.length > 8 ? '\n\nتوجد نتائج إضافية؛ ضيّق البحث باسم التخصص أو المؤسسة.' : '');
  }

  async function answerSpecialty(raw) {
    const data = await loadCatalog();
    const q = norm(raw);
    const wantsTiaret = /تيارت|tiaret|المؤسسات|اين يدرس|وين يدرس|يعرض في|مفتوح في/.test(q);
    const query = String(raw).replace(/.*?(?:تخصص|تخصصات|شعبه|شعب|فرع|عن|حول|في)\s*/i, '').trim();
    if (/عدد|كم|شحال/.test(q) && /وطني|التخصصات|تخصص/.test(q)) {
      const count = (data.nationalSpecialties || []).length;
      say(`الفهرس الوطني داخل الحزمة يحتوي على ${count} تخصصاً. هذه معلومة من ملف البيانات المرفق وليست إحصاءً حياً.`);
      return true;
    }
    if (wantsTiaret) {
      const hits = getTiaretMatches(data, query || raw);
      say(formatTiaret(hits));
      return true;
    }
    const hits = getNationalMatches(data, query || raw);
    say(formatNational(hits));
    return true;
  }

  function install() {
    if (typeof window.handleVoiceEmployeeCommand !== 'function') return false;
    if (window.handleVoiceEmployeeCommand.__v107Wrapped) return true;
    originalHandler = window.handleVoiceEmployeeCommand;
    const wrapped = async function(raw) {
      const cmd = String(raw || '').trim();
      if (cmd && isSpecialtyQuestion(cmd)) {
        try { await answerSpecialty(cmd); }
        catch (e) { console.error('[V107 Voice Knowledge]', e); say('تعذر تحميل فهرس التخصصات. تأكد من وجود الملف data/rnfc_takwin_catalog.json واتصال التطبيق بملفات الحزمة.'); }
        return;
      }
      return originalHandler.apply(this, arguments);
    };
    wrapped.__v107Wrapped = true;
    window.handleVoiceEmployeeCommand = wrapped;
    window.VOCTECHVoiceKnowledge = {
      load: loadCatalog,
      searchNational: async q => getNationalMatches(await loadCatalog(), q),
      searchTiaret: async q => getTiaretMatches(await loadCatalog(), q),
      stats: async () => {
        const d = await loadCatalog();
        return { nationalSpecialties: (d.nationalSpecialties || []).length,
          tiaretOffers: (d.tiaretOffers || []).length,
          branches: (d.branches || []).length, meta: d.meta || {} };
      }
    };
    console.info('[VOCTECH V107] Voice specialty knowledge connected.');
    return true;
  }

  // V104 and earlier command layers are loaded before this file. Retry briefly
  // in case a later script replaces the command handler during startup.
  let attempts = 0;
  const timer = setInterval(() => {
    attempts++;
    if (install() || attempts >= 30) clearInterval(timer);
  }, 250);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
})();
