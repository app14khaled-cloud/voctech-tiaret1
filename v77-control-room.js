
/* V77 — NEXUS CONTROL ROOM: additive intelligence, data quality, encrypted vault */
(() => {
  'use strict';
  const VERSION = '77.0';
  const ROOT_ID = 'v77-control-room';
  const KEY = 'voctech_v77_preferences';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const arr = (v) => Array.isArray(v) ? v : [];
  const getState = () => (typeof state !== 'undefined' && state && typeof state === 'object') ? state : {};
  const getUser = () => (typeof currentUser !== 'undefined' ? currentUser : null);
  const scoped = (id) => {
    const u = getUser();
    return !u || !u.instScope || u.instScope === id;
  };
  const normalize = (s) => String(s ?? '').toLowerCase()
    .replace(/[أإآٱ]/g, 'ا').replace(/[ى]/g, 'ي').replace(/[ؤ]/g, 'و').replace(/[ئ]/g, 'ي')
    .replace(/ـ/g, '').replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
  const now = () => new Date().toLocaleString('ar-DZ');
  let activeTab = 'overview';
  let lastReport = null;
  let currentSearch = '';
  let aiBusy = false;

  function getData() {
    const s = getState();
    const inst = arr(s.institutions).filter(i => scoped(i.id));
    const allowedIds = new Set(inst.map(i => i.id));
    const u = getUser();
    const staff = arr(s.staff).filter(x => !u || !u.instScope || x.instId === u.instScope);
    const archive = arr(s.archive).filter(x => !u || !u.instScope || x.instId === u.instScope);
    const notes = arr(s.notes).filter(x => !u || !u.instScope || x.instId === u.instScope);
    const logs = arr(s.logs);
    const meetings = arr(s.meetings).filter(x => !u || !u.instScope || x.instId === u.instScope);
    return { s, inst, staff, archive, notes, logs, meetings, allowedIds };
  }

  function analyze() {
    const { s, inst, staff, archive, notes, logs, meetings, allowedIds } = getData();
    const issues = [];
    const issue = (severity, title, count, description, examples = []) => {
      if (count > 0) issues.push({severity, title, count, description, examples});
    };
    const instCodes = new Map(), instNames = new Map();
    inst.forEach(i => {
      const code = normalize(i.code);
      const name = normalize(i.name);
      if (code) instCodes.set(code, (instCodes.get(code) || 0) + 1);
      if (name) instNames.set(name, (instNames.get(name) || 0) + 1);
    });
    const duplicateCodes = [...instCodes].filter(([,n]) => n > 1);
    const duplicateInstNames = [...instNames].filter(([,n]) => n > 1);
    issue('critical', 'رموز مؤسسات مكررة', duplicateCodes.length, 'قد تؤدي الرموز المكررة إلى دمج أو التباس السجلات.', duplicateCodes.map(([x,n]) => `${x} (${n})`));
    issue('warning', 'أسماء مؤسسات مكررة', duplicateInstNames.length, 'راجع ما إذا كانت سجلات المؤسسة نفسها مكررة أو فروعاً مستقلة.', duplicateInstNames.map(([x,n]) => `${x} (${n})`));
    const missingInstFields = inst.filter(i => !String(i.name || '').trim() || !String(i.code || '').trim());
    issue('warning', 'بيانات مؤسسات ناقصة', missingInstFields.length, 'توجد مؤسسة ينقصها الاسم أو الرمز.');

    const duplicateStaff = new Map();
    const unlinked = [], orphan = [], missingStaffFields = [], invalidHours = [], overHours = [];
    let required = 0, completed = 0, deficitPeople = 0, surplusPeople = 0;
    const byInst = new Map(inst.map(i => [i.id, {id:i.id, name:i.name || 'مؤسسة بلا اسم', staff:0, required:0, completed:0, deficit:0, surplus:0}]));
    staff.forEach(p => {
      const name = normalize(p.name);
      const key = `${name}|${String(p.instId || 'بدون مؤسسة')}`;
      if (name) {
        if (!duplicateStaff.has(key)) duplicateStaff.set(key, []);
        duplicateStaff.get(key).push(p);
      }
      if (!p.instId) unlinked.push(p);
      else if (!allowedIds.has(p.instId)) orphan.push(p);
      if (!String(p.name || '').trim() || !String(p.role || '').trim() || !String(p.specialty || '').trim()) missingStaffFields.push(p);
      const rh = Number(p.requiredHours), ch = Number(p.completedHours);
      if (!Number.isFinite(rh) || !Number.isFinite(ch) || rh < 0 || ch < 0) invalidHours.push(p);
      const r = Number.isFinite(rh) && rh > 0 ? rh : 0;
      const c = Number.isFinite(ch) && ch > 0 ? ch : 0;
      required += r; completed += c;
      if (c < r) deficitPeople++;
      if (c > r) surplusPeople++;
      if (r > 0 && c > r * 1.5) overHours.push(p);
      const entry = byInst.get(p.instId);
      if (entry) {
        entry.staff++; entry.required += r; entry.completed += c;
        entry.deficit += Math.max(0, r-c); entry.surplus += Math.max(0, c-r);
      }
    });
    const duplicates = [...duplicateStaff.values()].filter(g => g.length > 1);
    issue('critical', 'أسماء مكررة داخل المؤسسة', duplicates.length, 'هذه مجموعات تطابق الاسم والمؤسسة؛ تأكد من أنها ليست سجلات لشخص واحد.', duplicates.slice(0,8).map(g => `${g[0].name} — ${g.length} سجلات`));
    issue('warning', 'أساتذة دون ربط بمؤسسة', unlinked.length, 'السجلات غير المرتبطة لن تظهر بصورة صحيحة في تقارير المؤسسة.');
    issue('critical', 'روابط مؤسسات غير موجودة', orphan.length, 'بعض سجلات الأساتذة تشير إلى معرف مؤسسة غير موجود.');
    issue('warning', 'بيانات أساتذة ناقصة', missingStaffFields.length, 'اسم الأستاذ والرتبة والتخصص حقول أساسية للتحليل.');
    issue('critical', 'قيم حجم ساعي غير صالحة', invalidHours.length, 'توجد قيم سالبة أو غير رقمية في الساعات.');
    issue('warning', 'إنجاز أعلى كثيراً من المطلوب', overHours.length, 'تجاوز 150% من الحجم المطلوب؛ راجع الإدخال أو طبيعة التكليف قبل اتخاذ قرار.');

    const unstaffed = [...byInst.values()].filter(x => x.staff === 0);
    issue('warning', 'مؤسسات بلا أساتذة مسجلين', unstaffed.length, 'قد تكون غير معنية أو أن بيانات الموارد البشرية لم تدخل بعد.', unstaffed.slice(0,8).map(x=>x.name));
    const archiveMissing = archive.filter(a => !String(a.number||'').trim() || !String(a.subject||'').trim() || !String(a.date||'').trim());
    issue('warning', 'وثائق أرشيف ناقصة البيانات', archiveMissing.length, 'تحقق من الرقم والتاريخ والموضوع لسهولة الاسترجاع.');
    const unsigned = archive.filter(a => !a.signedBy && (String(a.workflow||'').includes('الإمضاء') || String(a.workflow||'').includes('تأشير')));
    issue('info', 'وثائق تنتظر التأشير', unsigned.length, 'راجع مسار الوثائق قبل إغلاق الملفات.');

    const totalRequired = required;
    const balance = completed - required;
    const completenessFields = (inst.length*2) + (staff.length*4) + (archive.length*3);
    const completeFields =
      inst.reduce((n,i)=>n+(String(i.name||'').trim()?1:0)+(String(i.code||'').trim()?1:0),0) +
      staff.reduce((n,p)=>n+(String(p.name||'').trim()?1:0)+(String(p.role||'').trim()?1:0)+(String(p.specialty||'').trim()?1:0)+(p.instId?1:0),0) +
      archive.reduce((n,a)=>n+(String(a.number||'').trim()?1:0)+(String(a.date||'').trim()?1:0)+(String(a.subject||'').trim()?1:0),0);
    const completeness = completenessFields ? Math.round(100*completeFields/completenessFields) : null;
    const errorCount = issues.filter(x=>x.severity==='critical').reduce((n,x)=>n+x.count,0);
    const warningCount = issues.filter(x=>x.severity==='warning').reduce((n,x)=>n+x.count,0);
    const risks = [...byInst.values()].sort((a,b)=>b.deficit-a.deficit).slice(0,8);
    return {
      generatedAt: now(), inst, staff, archive, notes, logs, meetings, issues, risks, byInst:[...byInst.values()],
      totals:{institutions:inst.length,staff:staff.length,archive:archive.length,notes:notes.length,logs:logs.length,meetings:meetings.length,
        required,completed,balance,deficitPeople,surplusPeople,unstaffed:unstaffed.length,duplicates:duplicates.length,
        critical:errorCount,warnings:warningCount,completeness}
    };
  }

  function localSuggestions(r) {
    const t = r.totals, out = [];
    if (t.critical) out.push({level:'عاجل', text:`عالج ${t.critical} مؤشرات حرجة قبل الاعتماد على التقارير.`});
    if (t.duplicates) out.push({level:'مراجعة', text:`راجع ${t.duplicates} مجموعة تشابه/تكرار في سجلات الأساتذة داخل المؤسسة.`});
    if (t.unstaffed) out.push({level:'مراجعة', text:`تحقق من ${t.unstaffed} مؤسسة لا يظهر لها أساتذة مسجلون.`});
    if (t.balance < 0) out.push({level:'تخطيط', text:`العجز المجمع يبلغ ${Math.abs(t.balance)} ساعة وفق القيم المدخلة؛ افحص التوزيع حسب المؤسسة والتخصص.`});
    if (t.balance > 0) out.push({level:'تخطيط', text:`الفائض المجمع يبلغ ${t.balance} ساعة؛ لا يعني تلقائياً وجود فائض قابل للتوزيع، بل يحتاج مراجعة التكليفات.`});
    if (t.completeness !== null && t.completeness < 90) out.push({level:'جودة البيانات', text:`اكتمال الحقول الأساسية ${t.completeness}%؛ استكمل البيانات قبل إعداد تقرير نهائي.`});
    if (!out.length) out.push({level:'مستقر',text:'لم تكشف قواعد الفحص الحالية عن مؤشرات بارزة. استمر في المراجعة الدورية.'});
    return out;
  }

  function reportText(r) {
    const t = r.totals;
    const lines = [
      'تقرير مركز القيادة والتحليل التشغيلي — V77',
      `تاريخ الإنشاء: ${r.generatedAt}`,
      'ملاحظة: المؤشرات التالية محسوبة من البيانات المتاحة داخل التطبيق، وليست تصنيفاً رسمياً.',
      '',
      'المؤشرات الأساسية',
      `المؤسسات: ${t.institutions}`,
      `الأساتذة والعمال: ${t.staff}`,
      `وثائق الأرشيف: ${t.archive}`,
      `الحجم الساعي المطلوب: ${t.required}`,
      `الحجم الساعي المنجز: ${t.completed}`,
      `الرصيد (منجز - مطلوب): ${t.balance}`,
      `الأشخاص دون بلوغ المطلوب: ${t.deficitPeople}`,
      `الأشخاص فوق المطلوب: ${t.surplusPeople}`,
      `اكتمال الحقول الأساسية: ${t.completeness === null ? 'لا توجد بيانات كافية' : t.completeness+'%'}`,
      '',
      'الملاحظات المكتشفة',
      ...r.issues.map(x=>`[${x.severity}] ${x.title}: ${x.count} — ${x.description}`),
      '',
      'توصيات تشغيلية',
      ...localSuggestions(r).map(x=>`[${x.level}] ${x.text}`),
      '',
      'تنبيه: يجب مراجعة السجلات الأصلية قبل اتخاذ قرارات إدارية أو مالية.'
    ];
    return lines.join('\n');
  }

  function download(name, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.style.display='none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 1500);
  }
  function downloadText(name, text, type='text/plain;charset=utf-8') {
    download(name, new Blob(['\uFEFF',text],{type}));
  }

  function panelShell() {
    let root = $(ROOT_ID);
    if (root) return root;
    root = document.createElement('div'); root.id=ROOT_ID; root.className='v77-overlay v77-hidden';
    root.innerHTML = `
      <section class="v77-window" role="dialog" aria-modal="true" aria-label="مركز القيادة V77">
        <header class="v77-header">
          <div class="v77-brand"><div class="v77-glyph">N</div><div><b>NEXUS CONTROL ROOM</b><small>ADMIN INTELLIGENCE OS · V77</small></div></div>
          <div class="v77-header-actions"><span id="v77-clock"></span><button id="v77-close" class="v77-icon-btn" aria-label="إغلاق">×</button></div>
        </header>
        <div class="v77-layout">
          <nav class="v77-rail">
            <button data-v77-tab="overview" class="active">◈ <span>نظرة القيادة</span></button>
            <button data-v77-tab="diagnostics">⌁ <span>سلامة البيانات</span></button>
            <button data-v77-tab="search">⌕ <span>البحث الشامل</span></button>
            <button data-v77-tab="copilot">✦ <span>العقل التحليلي</span></button>
            <button data-v77-tab="vault">⬡ <span>الخزنة المشفّرة</span></button>
            <button data-v77-tab="system">⚙ <span>فحص النظام</span></button>
            <div class="v77-rail-note">LOCAL ANALYSIS<br><b>فحص وبحث محليان</b><br>المزامنة السحابية تتبع إعدادات النظام الأصلي. لا يرسل V77 ملخصاً لمزود AI دون موافقتك.</div>
          </nav>
          <div class="v77-content" id="v77-content"></div>
        </div>
        <footer class="v77-footer"><span>V77 NEXUS · طبقة إضافية فوق النظام الأصلي</span><span id="v77-foot-status">جاهز</span></footer>
      </section>`;
    document.body.appendChild(root);
    root.querySelector('#v77-close').addEventListener('click', close);
    root.addEventListener('click', e=>{ if(e.target===root) close(); });
    root.querySelectorAll('[data-v77-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.v77Tab)));
    return root;
  }

  function open(tab='overview') {
    const app=$('app-shell');
    if(!app || app.classList.contains('hidden')) return;
    const root=panelShell();
    root.classList.remove('v77-hidden');
    setTab(tab);
    updateClock();
  }
  function close(){ const r=$(ROOT_ID); if(r) r.classList.add('v77-hidden'); }
  function updateClock(){ const e=$('v77-clock'); if(e) e.textContent=new Date().toLocaleString('ar-DZ'); }
  function setTab(tab) {
    activeTab=tab;
    const root=panelShell();
    root.querySelectorAll('[data-v77-tab]').forEach(b=>b.classList.toggle('active',b.dataset.v77Tab===tab));
    const c=$('v77-content');
    if(!c) return;
    const r=analyze(); lastReport=r;
    if(tab==='overview') c.innerHTML=renderOverview(r);
    else if(tab==='diagnostics') c.innerHTML=renderDiagnostics(r);
    else if(tab==='search') c.innerHTML=renderSearch();
    else if(tab==='copilot') c.innerHTML=renderCopilot();
    else if(tab==='vault') c.innerHTML=renderVault();
    else c.innerHTML=renderSystem(r);
    bindContent();
    $('v77-foot-status').textContent=`${r.totals.institutions} مؤسسة · ${r.totals.staff} سجل موارد بشرية`;
  }

  function renderOverview(r) {
    const t=r.totals, suggestions=localSuggestions(r);
    const issueCount=r.issues.reduce((n,x)=>n+x.count,0);
    return `
      <div class="v77-kicker">COMMAND INTELLIGENCE / 01</div>
      <div class="v77-title-row"><div><h2>مركز القيادة الذكي</h2><p>صورة تشغيلية آنية مبنية على السجلات الموجودة، لا على أرقام افتراضية.</p></div><button class="v77-btn" data-action="refresh">⟳ تحديث المؤشرات</button></div>
      <div class="v77-hero">
        <div><div class="v77-eyebrow">DATA COMPLETENESS · INTERNAL INDICATOR</div><div class="v77-score">${t.completeness===null?'—':t.completeness+'%'}</div><p>اكتمال الحقول الأساسية وفق حقول الاسم والرمز والربط والرتبة والتخصص والوثائق.</p></div>
        <div class="v77-orbit"><span>V77</span><small>INTELLIGENCE</small></div>
      </div>
      <div class="v77-kpis">
        ${kpi('المؤسسات',t.institutions,'◈')}
        ${kpi('الأساتذة والعمال',t.staff,'♙')}
        ${kpi('وثائق الأرشيف',t.archive,'▤')}
        ${kpi('الحجم المطلوب',`${fmt(t.required)} س`,'◷')}
        ${kpi('الحجم المنجز',`${fmt(t.completed)} س`,'✓')}
        ${kpi('الرصيد الساعي',`${t.balance>0?'+':''}${fmt(t.balance)} س`,t.balance<0?'!':'↗',t.balance<0?'bad':'')}
      </div>
      <div class="v77-grid2">
        <article class="v77-card"><div class="v77-card-head"><b>إنذارات تستحق المراجعة</b><span class="v77-tag ${issueCount?'warn':'good'}">${issueCount} مؤشر</span></div>
          ${r.issues.length?r.issues.slice(0,5).map(x=>`<div class="v77-alert"><i class="${x.severity}"></i><div><b>${esc(x.title)}</b><small>${x.count} — ${esc(x.description)}</small></div></div>`).join(''):'<div class="v77-empty">لا توجد مؤشرات بارزة وفق قواعد الفحص الحالية.</div>'}
          <button class="v77-link" data-go="diagnostics">فتح تقرير سلامة البيانات ←</button></article>
        <article class="v77-card"><div class="v77-card-head"><b>مساعد القرار التشغيلي</b><span class="v77-tag">اقتراحات محلية</span></div>
          ${suggestions.map(x=>`<div class="v77-suggestion"><small>${esc(x.level)}</small><p>${esc(x.text)}</p></div>`).join('')}
          <button class="v77-link" data-go="copilot">استشارة العقل التحليلي ←</button></article>
      </div>
      <div class="v77-card"><div class="v77-card-head"><b>المؤسسات حسب العجز الساعي المدخل</b><small>أعلى 8 مؤسسات — ساعات</small></div>
        ${r.risks.length?r.risks.map(x=>`<div class="v77-bar-row"><span title="${esc(x.name)}">${esc(x.name||'مؤسسة')}</span><div class="v77-bar"><i style="width:${barWidth(x.deficit,r.risks)}%"></i></div><b>${fmt(x.deficit)}</b></div>`).join(''):'<div class="v77-empty">لا توجد بيانات كافية.</div>'}
        <small class="v77-note">هذا الترتيب يعتمد على الفرق بين الساعات المطلوبة والمنجزة المدخلة، ولا يثبت وحده وجود نقص فعلي في التأطير.</small></div>
      <div class="v77-actions"><button class="v77-btn" data-action="report">▤ تنزيل التقرير التنفيذي</button><button class="v77-btn subtle" data-go="vault">⬡ إنشاء نسخة مشفّرة</button><button class="v77-btn subtle" data-go="search">⌕ البحث في كامل السجلات</button></div>`;
  }
  function fmt(v){ return new Intl.NumberFormat('ar-DZ',{maximumFractionDigits:1}).format(Number(v)||0); }
  function kpi(label,value,icon,cls=''){return `<div class="v77-kpi"><span>${icon}</span><small>${label}</small><b class="${cls}">${value}</b></div>`;}
  function barWidth(v,all){const max=Math.max(1,...all.map(x=>x.deficit)); return Math.max(1,Math.round(Math.max(0,v)/max*100));}

  function renderDiagnostics(r) {
    return `<div class="v77-kicker">DATA INTEGRITY / 02</div>
      <div class="v77-title-row"><div><h2>مختبر سلامة البيانات</h2><p>الكشف يتم دون تعديل السجلات تلقائياً. راجع النتائج قبل أي تغيير.</p></div><button class="v77-btn" data-action="refresh">⟳ إعادة الفحص</button></div>
      <div class="v77-diagnostic-top"><div><b>${r.issues.reduce((n,x)=>n+x.count,0)}</b><small>إجمالي المؤشرات المرصودة</small></div><div><b>${r.totals.critical}</b><small>مؤشرات حرجة</small></div><div><b>${r.totals.warnings}</b><small>ملاحظات للمراجعة</small></div><div><b>${r.totals.completeness===null?'—':r.totals.completeness+'%'}</b><small>اكتمال الحقول الأساسية</small></div></div>
      <div class="v77-card">
      ${r.issues.length?r.issues.map(x=>`<div class="v77-issue"><div class="v77-issue-top"><span class="v77-severity ${x.severity}">${x.severity==='critical'?'حرج':x.severity==='warning'?'مراجعة':'معلومة'}</span><b>${esc(x.title)}</b><strong>${x.count}</strong></div><p>${esc(x.description)}</p>${x.examples?.length?`<small>أمثلة: ${x.examples.map(esc).join(' • ')}</small>`:''}</div>`).join(''):'<div class="v77-empty">لم يتم اكتشاف ملاحظات وفق قواعد الفحص الحالية.</div>'}
      </div>
      <div class="v77-actions"><button class="v77-btn" data-action="issues-csv">تنزيل قائمة المؤشرات CSV</button><button class="v77-btn subtle" data-action="report">تنزيل تقرير الفحص TXT</button></div>
      <div class="v77-warning"><b>قاعدة مهمة:</b> لا تُحذف السجلات المتشابهة تلقائياً. قد يكون للأستاذ نفسه أكثر من تكليف أو سجل، ويجب التحقق من الوثائق قبل الدمج.</div>`;
  }

  function renderSearch() {
    return `<div class="v77-kicker">UNIFIED FINDER / 03</div><div class="v77-title-row"><div><h2>محرك البحث الشامل</h2><p>بحث محلي عبر المؤسسات والأساتذة والعمال والأرشيف والملاحظات والاجتماعات.</p></div></div>
      <div class="v77-searchbar"><input id="v77-search-input" value="${esc(currentSearch)}" placeholder="اكتب اسماً أو تخصصاً أو رقماً أو موضوع مراسلة..." autocomplete="off"><button class="v77-btn" data-action="search">بحث</button></div>
      <div id="v77-search-results">${currentSearch?renderSearchResults(currentSearch):'<div class="v77-empty">ابدأ بكلمة واحدة. البحث يبقى داخل هذا الجهاز.</div>'}</div>
      <small class="v77-note">تُحترم حدود المؤسسة المحددة في حساب الدخول عند عرض سجلات المؤسسات والموارد البشرية المرتبطة بها.</small>`;
  }

  function searchIndex(q) {
    const {inst,staff,archive,notes,meetings,allowedIds}=getData();
    const query=normalize(q); if(!query) return [];
    const results=[];
    const add=(type,title,sub,id,score,action)=>results.push({type,title,sub,id,score,action});
    inst.forEach(x=>{const hay=normalize([x.name,x.code,x.address,x.sector,x.phone].join(' '));if(hay.includes(query))add('مؤسسة',x.name||'مؤسسة بلا اسم',`الرمز: ${x.code||'—'}`,x.id,hay===query?4:2,'institution')});
    staff.forEach(x=>{const hay=normalize([x.name,x.role,x.specialty,x.instId].join(' '));if(hay.includes(query))add('مورد بشري',x.name||'دون اسم',`${x.role||'—'} · ${x.specialty||'—'} · ${instName(x.instId)}`,x.id,hay===query?4:2,'staff')});
    archive.forEach(x=>{const hay=normalize([x.number,x.date,x.subject,x.notes,x.type,x.workflow].join(' '));if(hay.includes(query))add('أرشيف',x.subject||'وثيقة بلا موضوع',`${x.type||'وثيقة'} · ${x.number||'دون رقم'} · ${x.date||'دون تاريخ'}`,x.id,hay===query?4:2,'archive')});
    notes.forEach(x=>{const hay=normalize([x.title,x.text,x.content,x.body].join(' '));if(hay.includes(query))add('ملاحظة',x.title||String(x.text||x.content||'ملاحظة').slice(0,80),'دفتر الملاحظات',x.id,1,'note')});
    meetings.forEach(x=>{const hay=normalize([x.title,x.subject,x.date,x.notes,x.decision].join(' '));if(hay.includes(query))add('اجتماع',x.title||x.subject||'اجتماع',`${x.date||''} · ${x.status||''}`,x.id,1,'meeting')});
    return results.sort((a,b)=>b.score-a.score).slice(0,80);
  }
  function instName(id){const x=arr(getState().institutions).find(i=>i.id===id);return x?.name||'مؤسسة غير محددة';}
  function renderSearchResults(q) {
    const found=searchIndex(q);
    if(!found.length)return '<div class="v77-empty">لا توجد نتائج مطابقة.</div>';
    return `<div class="v77-results-head">عُثر على ${found.length} نتيجة</div>`+found.map((x,i)=>`<button class="v77-result" data-search-result="${i}"><span class="v77-result-type">${esc(x.type)}</span><span><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span><span>↗</span></button>`).join('');
  }

  function renderCopilot() {
    let providers=[];
    try { providers=typeof V72_PROVIDERS!=='undefined'?V72_PROVIDERS:[]; } catch(_){}
    let keys={}; try { keys=typeof _v72LoadKeys==='function'?_v72LoadKeys():{}; } catch(_){}
    const opts=providers.map(p=>`<option value="${esc(p.id)}">${esc(p.label)}${(keys[p.id]?.key || p.id==='custom')?' · متاح إعدادياً':' · غير مهيأ'}</option>`).join('');
    const available=providers.filter(p=>keys[p.id]?.key || p.id==='custom').length;
    return `<div class="v77-kicker">EXECUTIVE COPILOT / 04</div><div class="v77-title-row"><div><h2>العقل التحليلي</h2><p>يستفيد من موصلات الذكاء الاصطناعي الموجودة في V72، ويضيف إليها سياقاً إحصائياً من النظام.</p></div><span class="v77-tag">${available} مسار متاح إعدادياً</span></div>
      <div class="v77-warning"><b>خصوصية البيانات:</b> لن يُرسل أي ملخص من قاعدة النظام إلا بعد تحديد مربع الموافقة أدناه. الملخص المرسل إحصائي فقط ولا يتضمن أسماء الأساتذة أو أرقامهم أو نصوص المراسلات.</div>
      <div class="v77-card">
        <div class="v77-field"><label>مزود الذكاء الاصطناعي</label><select id="v77-provider"><option value="auto">تلقائي — أول مزود مهيأ</option>${opts}</select></div>
        <label class="v77-consent"><input type="checkbox" id="v77-consent"><span>أوافق على إرسال ملخص إحصائي غير معرّف من بيانات النظام إلى مزود الذكاء الاصطناعي المختار لتحليل طلبي.</span></label>
        <div class="v77-chat-log" id="v77-ai-output"><div class="v77-empty">اسأل مثلاً: ما أولويات تحسين جودة البيانات؟ أو كيف أقرأ العجز الساعي؟</div></div>
        <div class="v77-chat-entry"><textarea id="v77-ai-query" rows="3" placeholder="اكتب سؤالك التحليلي هنا..."></textarea><button class="v77-btn" data-action="ask-ai">تحليل السؤال ✦</button></div>
        <button class="v77-link" data-action="connector">إعداد مفاتيح ومزودي الذكاء الاصطناعي ←</button>
      </div>
      <div class="v77-card"><b>مسارات محلية دون اتصال خارجي</b><p class="v77-muted">يمكنك طلب تقرير المؤشرات أو كشف التكرار أو تنزيل بيانات الفحص دون إرسال أي شيء إلى مزود خارجي.</p><div class="v77-actions"><button class="v77-btn subtle" data-go="diagnostics">فحص البيانات</button><button class="v77-btn subtle" data-action="report">تقرير تنفيذي</button></div></div>`;
  }

  function renderVault() {
    const u=getUser();
    if(!u || u.role!=='admin' || u.instScope) {
      return `<div class="v77-kicker">CRYPTOGRAPHIC VAULT / 05</div>
        <div class="v77-title-row"><div><h2>الخزنة المشفّرة</h2><p>إدارة النسخ الكاملة تتطلب صلاحية مدير النظام العام.</p></div></div>
        <div class="v77-warning"><b>تم تقييد هذه الوحدة:</b> النسخة الكاملة قد تحتوي بيانات مؤسسات أخرى ومعلومات حسابات وإعدادات. لا تتوفر لمستخدم محدود النطاق.</div>`;
    }
    return `<div class="v77-kicker">CRYPTOGRAPHIC VAULT / 05</div><div class="v77-title-row"><div><h2>الخزنة المشفّرة</h2><p>نسخة احتياطية محمية بكلمة مرور باستخدام AES‑GCM واشتقاق مفتاح PBKDF2.</p></div><span class="v77-tag good">تشفير داخل المتصفح</span></div>
      <div class="v77-vault-hero"><div class="v77-vault-icon">⬡</div><div><b>نسختك الاحتياطية تحت سيطرتك</b><p>يُشفّر ملف النسخة قبل تنزيله. لا يُرسل الملف إلى أي خادم. احتفظ بكلمة المرور؛ لا يمكن استرجاعها من التطبيق.</p></div></div>
      <div class="v77-card"><h3>إنشاء نسخة احتياطية مشفّرة</h3><p class="v77-muted">تتضمن النسخة بيانات المؤسسات والأساتذة والأرشيف والملاحظات والإعدادات المخزنة في حالة التطبيق. لا تتضمن مفاتيح موصلات V72 المحفوظة في مساحة مستقلة.</p>
        <div class="v77-field"><label>كلمة مرور التشفير</label><input id="v77-backup-pass" type="password" minlength="10" placeholder="10 أحرف على الأقل — استخدم عبارة طويلة"></div>
        <div class="v77-field"><label>تأكيد كلمة المرور</label><input id="v77-backup-pass2" type="password" placeholder="أعد كتابة كلمة المرور"></div>
        <button class="v77-btn" data-action="encrypt-backup">🔐 تشفير وتنزيل النسخة</button>
      </div>
      <div class="v77-card"><h3>استعادة نسخة مشفّرة</h3><p class="v77-muted">سيتم التحقق من بنية النسخة قبل استبدال حالة التطبيق. لا يتم استيراد ملف غير صالح.</p><input id="v77-restore-file" type="file" accept=".gemmavault,.json,application/json"><div class="v77-field"><label>كلمة مرور النسخة</label><input id="v77-restore-pass" type="password" placeholder="كلمة المرور المستخدمة عند التشفير"></div><button class="v77-btn danger" data-action="decrypt-restore">فك التشفير واستعادة البيانات</button>
      </div>
      <div class="v77-warning">تنبيه: هذه الخزنة تحمي ملف النسخة الاحتياطية. لا تعني أن بيانات التطبيق أثناء الاستخدام مشفّرة داخل المتصفح أو في Firebase.</div>`;
  }

  function renderSystem(r) {
    const checks = [
      ['هيكل البيانات', Array.isArray(getState().institutions)&&Array.isArray(getState().staff),'وجود مصفوفتَي المؤسسات والموارد البشرية'],
      ['محرك التشفير', !!(window.crypto&&crypto.subtle),'Web Crypto API'],
      ['التخزين المحلي', testLocalStorage(),'إمكانية الكتابة والقراءة في localStorage'],
      ['Service Worker', 'serviceWorker' in navigator,'دعم العمل كتطبيق ويب تقدمي'],
      ['محرك الرسوم', typeof Chart!=='undefined','Chart.js'],
      ['PDF', !!(window.jspdf||window.jsPDF),'jsPDF'],
      ['قراءة الجداول', typeof XLSX!=='undefined','SheetJS'],
      ['قاعدة Firebase', !!(window.firebase&&firebase.firestore),'مكتبة Firebase متاحة — لا يعني ذلك أن قواعد الخادم آمنة أو أن الاتصال ناجح']
    ];
    return `<div class="v77-kicker">SYSTEM SELF-CHECK / 06</div><div class="v77-title-row"><div><h2>فحص النظام والاعتمادية</h2><p>اختبارات بيئية محلية وملاحظات أمنية تحتاج متابعة.</p></div><button class="v77-btn" data-action="refresh">⟳ إعادة الفحص</button></div>
      <div class="v77-card">${checks.map(x=>`<div class="v77-check"><span class="${x[1]?'ok':'bad'}">${x[1]?'✓':'!'}</span><div><b>${esc(x[0])}</b><small>${esc(x[2])}</small></div><em>${x[1]?'متاح':'غير متاح'}</em></div>`).join('')}</div>
      <div class="v77-card"><div class="v77-card-head"><b>تقدير مساحة التخزين</b><button class="v77-link" data-action="storage">قياس المساحة</button></div><div id="v77-storage-result" class="v77-muted">اضغط قياس المساحة لعرض تقدير المتصفح.</div></div>
      <div class="v77-card"><b>ملاحظات أمنية مهمة من مراجعة الشيفرة</b>
        <div class="v77-issue"><div class="v77-issue-top"><span class="v77-severity critical">حرج قبل النشر العام</span><b>صلاحيات الدور في الواجهة</b></div><p>إخفاء الأزرار حسب الدور داخل JavaScript ليس حماية خادمية. يجب فرض صلاحيات Firebase Security Rules أو خادم وسيط موثوق، ويفضل استخدام Custom Claims.</p></div>
        <div class="v77-issue"><div class="v77-issue-top"><span class="v77-severity warning">يتطلب إعداداً</span><b>سياسات Firestore</b></div><p>لم يتضمن الملف المرفوع ملف قواعد Firestore؛ لا يمكنني التحقق من منع القراءة أو الكتابة غير المصرح بها. راجع SECURITY_REVIEW_AR.md قبل نشر البيانات الحقيقية.</p></div>
        <div class="v77-issue"><div class="v77-issue-top"><span class="v77-severity warning">تحسين</span><b>مفتاح Firebase الظاهر في الواجهة</b></div><p>إعداد العميل ليس كلمة مرور خادمية بحد ذاته، لكن يجب تقييده على مستوى Google Cloud وحماية Firestore بقواعد صارمة.</p></div>
      </div>
      <div class="v77-actions"><button class="v77-btn" data-action="security-report">تنزيل تقرير المراجعة الأمنية</button><button class="v77-btn subtle" data-action="report">تقرير المؤشرات</button></div>`;
  }

  function testLocalStorage(){try{const k='v77_test_'+Date.now();localStorage.setItem(k,'1');const ok=localStorage.getItem(k)==='1';localStorage.removeItem(k);return ok}catch(_){return false}}

  function bindContent() {
    const root=$('v77-content'); if(!root)return;
    root.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.go)));
    root.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>runAction(b.dataset.action)));
    const search=$('v77-search-input');
    if(search) search.addEventListener('keydown',e=>{if(e.key==='Enter'){currentSearch=search.value;setTab('search')}});
    root.querySelectorAll('[data-search-result]').forEach(b=>b.addEventListener('click',()=>{
      const results=searchIndex(currentSearch); const x=results[Number(b.dataset.searchResult)]; if(!x)return;
      try {
        if(x.action==='institution'&&typeof openInstitutionProfile==='function') openInstitutionProfile(x.id);
        else if(x.action==='staff'&&typeof openStaffModal==='function') openStaffModal(x.id);
        else if(x.action==='archive'&&typeof openArchiveQR==='function') openArchiveQR(x.id);
        else if(x.action==='note'&&typeof showToast==='function') showToast('تم العثور على الملاحظة في فهرس البحث؛ افتح دفتر الملاحظات لمراجعتها.');
        else if(x.action==='meeting'&&typeof showToast==='function') showToast('تم العثور على الاجتماع؛ افتح مركز الاجتماعات لمراجعته.');
        close();
      } catch(e){ console.warn('V77 open record:',e); }
    }));
  }

  async function runAction(action) {
    if(action==='refresh'){setTab(activeTab); toast('تم تحديث التحليل من البيانات الحالية.');}
    else if(action==='search'){currentSearch=($('v77-search-input')?.value||'').trim(); const area=$('v77-search-results'); if(area)area.innerHTML=renderSearchResults(currentSearch); bindContent();}
    else if(action==='report'){const r=analyze();downloadText('تقرير_مركز_القيادة_V77.txt',reportText(r));toast('تم تنزيل التقرير.');}
    else if(action==='issues-csv'){exportIssues();}
    else if(action==='connector'){close();if(typeof openV72ConnectorModal==='function')openV72ConnectorModal();else toast('موصل V72 غير متاح في هذه النسخة.');}
    else if(action==='ask-ai') await askAI();
    else if(action==='encrypt-backup') await encryptBackup();
    else if(action==='decrypt-restore') await decryptRestore();
    else if(action==='storage') await estimateStorage();
    else if(action==='security-report') downloadText('مراجعة_أمنية_V77.txt',securityReport());
  }
  function toast(msg){try{if(typeof showToast==='function')showToast(msg,'success');else console.info(msg)}catch(_){console.info(msg)}}

  function exportIssues() {
    const r=analyze();
    const rows=[['الخطورة','المؤشر','العدد','الوصف'],...r.issues.map(x=>[x.severity,x.title,x.count,x.description])];
    const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
    downloadText('مؤشرات_سلامة_البيانات_V77.csv',csv,'text/csv;charset=utf-8');
  }

  function buildAiContext(r) {
    const t=r.totals;
    return [
      'ملخص إحصائي داخلي للنظام (لا يحتوي على أسماء أشخاص أو أسماء مؤسسات أو أرقام هواتف أو نصوص وثائق):',
      `عدد المؤسسات: ${t.institutions}`,
      `عدد سجلات الموارد البشرية: ${t.staff}`,
      `عدد وثائق الأرشيف: ${t.archive}`,
      `الحجم الساعي الإجمالي المطلوب: ${t.required}`,
      `الحجم الساعي الإجمالي المنجز: ${t.completed}`,
      `الرصيد الساعي: ${t.balance}`,
      `عدد السجلات دون بلوغ الساعات المطلوبة: ${t.deficitPeople}`,
      `عدد السجلات فوق المطلوب: ${t.surplusPeople}`,
      `مجموعات الأسماء المتطابقة داخل المؤسسة: ${t.duplicates}`,
      `مؤسسات بلا أساتذة مسجلين: ${t.unstaffed}`,
      `المؤشرات الحرجة: ${t.critical}`,
      `الملاحظات: ${t.warnings}`,
      `اكتمال الحقول الأساسية: ${t.completeness===null?'غير متاح':t.completeness+'%'}`
    ].join('\n');
  }

  async function askAI() {
    if(aiBusy)return;
    const q=$('v77-ai-query')?.value.trim(); if(!q){toast('اكتب سؤالاً أولاً.');return;}
    let providers=[],keys={};
    try{providers=typeof V72_PROVIDERS!=='undefined'?V72_PROVIDERS:[];keys=typeof _v72LoadKeys==='function'?_v72LoadKeys():{};}catch(_){}
    if(!providers.length||typeof _v72CallProvider!=='function'){toast('موصل الذكاء الاصطناعي غير متاح.');return;}
    const chosen=$('v77-provider')?.value||'auto';
    const order=chosen==='auto'?providers.filter(p=>keys[p.id]?.key||p.id==='custom'):providers.filter(p=>p.id===chosen);
    if(!order.length){toast('لا يوجد مزود مهيأ. افتح إعدادات الموصل أولاً.');return;}
    const consent=!!$('v77-consent')?.checked;
    const context=consent?('\n\n'+buildAiContext(analyze())):'';
    const panel=$('v77-ai-output'); if(panel)panel.innerHTML='<div class="v77-ai-wait">⏳ جارٍ الاتصال بالمزود المختار…</div>';
    aiBusy=true; const btn=document.querySelector('#v77-content [data-action="ask-ai"]');if(btn){btn.disabled=true;btn.textContent='جارٍ التحليل…';}
    const prompt='المهمة: '+q+context+'\n\nأجب بالعربية الفصحى. فرّق بين ما تدعمه الأرقام وما هو استنتاج. لا تفترض وجود بيانات غير مذكورة. لا تصدر حكماً قانونياً أو مالياً ملزماً. اقترح خطوات عملية قابلة للتحقق.';
    let answer='',source='';
    for(const p of order){
      try{
        const cfg=keys[p.id]||{};
        if(!cfg.key&&p.id!=='custom')continue;
        answer=await _v72CallProvider(p,cfg,prompt);
        if(answer){source=p.label;break;}
      }catch(e){console.warn('V77 provider failure',p.id,e);}
    }
    if(panel){
      if(answer)panel.innerHTML=`<div class="v77-ai-answer"><div class="v77-ai-source">تمت الإجابة عبر ${esc(source)}${consent?' · ملخص إحصائي فقط':' · دون سياق قاعدة البيانات'}</div><div class="v77-ai-text">${esc(answer)}</div></div>`;
      else panel.innerHTML='<div class="v77-empty">تعذر الوصول إلى أي مزود. تحقق من المفاتيح أو الرابط المحلي والاتصال.</div>';
    }
    aiBusy=false;if(btn){btn.disabled=false;btn.textContent='تحليل السؤال ✦';}
  }

  const enc = (b) => {
    const bytes = new Uint8Array(b); let binary = '';
    for (let i=0; i<bytes.length; i+=0x8000) binary += String.fromCharCode(...bytes.subarray(i, i+0x8000));
    return btoa(binary);
  };
  const dec = (s) => Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  async function deriveVaultKey(pass,salt,usage) {
    const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,usage);
  }
  async function encryptBackup() {
    const u=getUser();
    if(!u || u.role!=='admin' || u.instScope){toast('النسخة الكاملة متاحة لمدير النظام العام فقط.');return;}
    if(!crypto?.subtle){toast('التشفير يحتاج متصفحاً حديثاً وسياق HTTPS أو localhost.');return;}
    const p1=$('v77-backup-pass')?.value||'',p2=$('v77-backup-pass2')?.value||'';
    if(p1.length<10){toast('اجعل كلمة المرور 10 أحرف على الأقل، والأفضل عبارة طويلة.');return;}
    if(p1!==p2){toast('كلمتا المرور غير متطابقتين.');return;}
    try{
      const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
      const key=await deriveVaultKey(p1,salt,['encrypt']);
      const payload={format:'VOCTECH_STATE_BACKUP',schema:1,createdAt:new Date().toISOString(),app:'ADMIN INTELLIGENCE OS V77',data:getState()};
      const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(payload)));
      const packet={format:'VOCTECH-GEMMAVAULT',version:1,kdf:'PBKDF2-SHA256',iterations:310000,cipher:'AES-256-GCM',salt:enc(salt),iv:enc(iv),data:enc(cipher)};
      download('voctech-v77-'+new Date().toISOString().slice(0,10)+'.gemmavault',new Blob([JSON.stringify(packet)],{type:'application/json'}));
      $('v77-backup-pass').value='';$('v77-backup-pass2').value='';
      toast('تم إنشاء نسخة مشفّرة وتنزيلها. احتفظ بكلمة المرور في مكان آمن.');
    }catch(e){console.error(e);toast('فشل إنشاء النسخة المشفّرة.');}
  }
  async function decryptRestore() {
    const u=getUser();
    if(!u || u.role!=='admin' || u.instScope){toast('استعادة قاعدة البيانات الكاملة تتطلب مدير النظام العام.');return;}
    const f=$('v77-restore-file')?.files?.[0],pass=$('v77-restore-pass')?.value||'';
    if(!f||!pass){toast('اختر ملف النسخة وأدخل كلمة مرورها.');return;}
    if(!crypto?.subtle){toast('التشفير غير متاح في هذا المتصفح.');return;}
    try{
      if(f.size > 25*1024*1024) throw new Error('حجم الملف يتجاوز الحد الآمن (25 ميغابايت).');
      const packet=JSON.parse(await f.text());
      if(packet.format!=='VOCTECH-GEMMAVAULT'||packet.version!==1||packet.kdf!=='PBKDF2-SHA256'||packet.cipher!=='AES-256-GCM')throw new Error('صيغة الملف غير معروفة.');
      if(packet.iterations!==310000)throw new Error('إعدادات اشتقاق المفتاح غير مدعومة.');
      const key=await deriveVaultKey(pass,dec(packet.salt),['decrypt']);
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:dec(packet.iv)},key,dec(packet.data));
      const payload=JSON.parse(new TextDecoder().decode(plain));
      const d=payload?.data;
      if(payload?.format!=='VOCTECH_STATE_BACKUP'||!d||!Array.isArray(d.institutions)||!Array.isArray(d.staff)||!Array.isArray(d.users)||!Array.isArray(d.archive))throw new Error('محتوى النسخة لا يطابق بنية النظام.');
      const count=d.institutions.length+d.staff.length+d.archive.length;
      if(!window.confirm(`سيتم استبدال بيانات هذا الجهاز ببيانات النسخة المؤرخة ${payload.createdAt||'غير معروف'}، وعدد سجلاتها التقريبي ${count}. تأكد أنك أنشأت نسخة من الحالة الحالية. هل تريد المتابعة؟`))return;
      const target=getState();
      Object.keys(target).forEach(k=>delete target[k]);
      Object.keys(d).forEach(k=>{ if(!['__proto__','prototype','constructor'].includes(k)) target[k]=d[k]; });
      // Legacy plaintext credentials are never retained in the restored state.
      target.users=target.users.map(u=>{const x={...u};delete x.password;delete x.pass;return x;});
      if(typeof saveState==='function')saveState(true);
      if(typeof renderAll==='function')renderAll();
      if(typeof updateHeroDashboard==='function')updateHeroDashboard();
      $('v77-restore-pass').value='';
      toast('تمت استعادة النسخة. راجع اتصال السحابة قبل مزامنة البيانات.');
      setTab('overview');
    }catch(e){console.error(e);toast(e.name==='OperationError'?'كلمة المرور غير صحيحة أو الملف تالف.':(e.message||'تعذر استعادة النسخة.'));}
  }

  async function estimateStorage() {
    const el=$('v77-storage-result'); if(!el)return;el.textContent='جارٍ قياس مساحة التخزين…';
    try{
      const est=await navigator.storage?.estimate?.();
      if(!est){el.textContent='واجهة تقدير المساحة غير مدعومة في هذا المتصفح.';return;}
      const used=(est.usage||0)/1048576,quota=(est.quota||0)/1048576;
      const pct=quota?Math.round(100*used/quota):0;
      const localBytes=new Blob([JSON.stringify(getState())]).size;
      el.innerHTML=`المستخدم على مستوى الموقع: <b>${used.toFixed(1)} MB</b> من <b>${quota.toFixed(1)} MB</b> (${pct}%).<br>حجم حالة التطبيق الحالية تقريباً: <b>${(localBytes/1048576).toFixed(2)} MB</b>.`;
    }catch(e){el.textContent='تعذر تقدير المساحة: '+e.message;}
  }

  function securityReport() {
    return [
      'مراجعة أمنية أولية — ADMIN INTELLIGENCE OS V77',
      `تاريخ المراجعة: ${now()}`,
      '',
      '1) ما يظهر من مراجعة الحزمة:',
      '- تسجيل الدخول مبني على Firebase Authentication في المتصفح.',
      '- خرائط الأدوار وبعض صلاحيات الواجهة تحسب داخل JavaScript؛ إخفاء الأزرار ليس بديلاً عن فرض الصلاحية على الخادم.',
      '- تخزين حالة التطبيق يتم عبر localStorage، وهو غير مشفر تلقائياً.',
      '- إعداد Firebase client ظاهر داخل صفحة التطبيق. إعداد العميل ليس سراً خادمياً، لكن يجب تقييد مفتاح API حسب النطاق والخدمات.',
      '- تتم مزامنة حالة واسعة من التطبيق في وثيقة Firestore واحدة؛ يلزم فحص قواعد القراءة والكتابة، حدود الوثيقة، ومنع تضارب الكتابة.',
      '- لم يتضمن الملف المرفوع ملف firestore.rules أو Cloud Functions؛ لا يمكن تدقيق قواعد الخادم أو تأكيد عزل بوابة المؤسسة.',
      '- بعض مفاتيح مزودي AI تحفظ في localStorage بحسب تصميم موصل V72؛ يمكن لأي سكربت يعمل على النطاق نفسه الوصول إليها.',
      '',
      '2) إجراءات موصى بها قبل إدخال بيانات حقيقية:',
      '- إلغاء أي كلمات مرور افتراضية/نصية وتغيير كلمات مرور الحسابات التي سبق استعمالها.',
      '- فرض Firebase Security Rules على كل Collection، واستخدام Custom Claims للأدوار الإدارية.',
      '- عدم الاعتماد على instScope أو role القادم من بيانات عميل قابلة للتعديل كشرط أمني خادمي.',
      '- نقل الصلاحيات الحساسة وبوابة التقديم المؤسسي إلى Cloud Functions أو خادم موثوق مع تحقق خادمي من رموز المؤسسة.',
      '- تفعيل قيود Firebase API key حسب HTTP referrers والخدمات المطلوبة.',
      '- استخدام HTTPS، تفعيل MFA للحسابات الإدارية، مراجعة سجلات الدخول، واختبار قواعد Firestore في Emulator.',
      '- فصل بيانات كل مديرية/مؤسسة حسب الحاجة، وإدارة التعارضات والإصدارات بدلاً من الكتابة العمياء على وثيقة واحدة.',
      '- إجراء نسخ احتياطية دورية واختبار الاستعادة فعلياً.',
      '',
      '3) حدود هذه المراجعة:',
      'هذه مراجعة للملفات الموجودة في الحزمة، وليست اختبار اختراق أو تدقيقاً لقواعد Firebase الفعلية أو مشروع Google Cloud.'
    ].join('\n');
  }

  function runCommand(text) {
    const q=normalize(text);
    if(/مكرر|تكرار|ازدواج/.test(q)){open('diagnostics');return true;}
    if(/تقرير|ملخص|احصائ|إحصائ/.test(q)){open('overview');return true;}
    if(/نسخ|احتياط|خزنه|خزنة/.test(q)){open('vault');return true;}
    if(/بحث|ابحث/.test(q)){open('search');return true;}
    if(/مساعد|ذكاء|تحليل/.test(q)){open('copilot');return true;}
    return false;
  }

  function installLauncher() {
    if($('v77-launcher'))return;
    const b=document.createElement('button');b.id='v77-launcher';b.type='button';
    b.innerHTML='<span>✦</span><b>مركز القيادة</b><small>V77</small>';
    b.addEventListener('click',()=>open('overview'));document.body.appendChild(b);
    const app=$('app-shell');
    const update=()=>{const visible=app&&!app.classList.contains('hidden');b.classList.toggle('v77-launcher-visible',!!visible);if(!visible)close();};
    update();
    if(app){new MutationObserver(update).observe(app,{attributes:true,attributeFilter:['class']});}
    document.addEventListener('keydown',e=>{
      if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.code==='Space'){e.preventDefault();open('overview');}
      if(e.key==='Escape'&&!$('v77-control-room')?.classList.contains('v77-hidden'))close();
    });
  }

  function installMigration() {
    try{
      const s=getState(); let changed=false;
      if(Array.isArray(s.users)){
        s.users=s.users.map(u=>{
          const copy={...u};
          if(Object.prototype.hasOwnProperty.call(copy,'password')){delete copy.password;changed=true;}
          if(Object.prototype.hasOwnProperty.call(copy,'pass')){delete copy.pass;changed=true;}
          return copy;
        });
      }
      if(changed&&typeof saveState==='function')saveState(true);
    }catch(e){console.warn('V77 migration skipped',e);}
  }

  function addStatusBadge() {
    const badge=$('v76-obsidian-badge');
    if(badge){badge.textContent='OBSIDIAN OS · V77 NEXUS';badge.title='مركز القيادة V77';badge.style.cursor='pointer';badge.addEventListener('click',()=>open('overview'));}
  }

  function boot() {
    installMigration();installLauncher();panelShell();addStatusBadge();
    // Re-scan after Firebase/cloud hydration and late app render.
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('v77-control-room')?.classList.contains('v77-hidden'))setTab(activeTab);});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();

  window.VOCTECH_V77 = Object.freeze({
    version: VERSION,
    analyze,
    runCommand,
    open,
    close,
    refresh: () => analyze(),
    report: () => reportText(analyze())
  });
})();
