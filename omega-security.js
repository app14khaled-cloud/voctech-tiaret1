/* GAMMA OMEGA // Security & Privacy Console
 * Client-side encrypted export, privacy curtain, and local integrity diagnostics.
 * This module does NOT encrypt the application's live localStorage/Firestore data.
 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const enc = new TextEncoder();
  const b64 = (buf) => { const a = new Uint8Array(buf); let out = ''; for (let i=0;i<a.length;i+=0x8000) out += String.fromCharCode(...a.subarray(i, i+0x8000)); return btoa(out); }
  const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const stamp = () => new Date().toISOString();
  const log = (msg) => {
    const el = $('omega-sec-log');
    if (el) { const p = document.createElement('p'); p.textContent = `${new Date().toLocaleTimeString()} · ${msg}`; el.prepend(p); }
  };
  const keys = () => Object.keys(localStorage).sort();
  async function derive(pass, salt, usages) {
    const material = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'}, material,
      {name:'AES-GCM',length:256}, false, usages);
  }
  async function encryptFile(file, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await derive(pass, salt, ['encrypt']);
    const plain = await file.arrayBuffer();
    const cipher = await crypto.subtle.encrypt({name:'AES-GCM',iv}, key, plain);
    return {format:'GAMMA-OMEGA-VAULT',version:1,kdf:'PBKDF2-SHA256',iterations:600000,cipher:'AES-256-GCM',
      createdAt:stamp(),fileName:file.name,fileType:file.type||'application/octet-stream',plainBytes:file.size,
      salt:b64(salt),iv:b64(iv),payload:b64(cipher)};
  }
  async function decryptVault(v, pass) {
    if (!v || v.format!=='GAMMA-OMEGA-VAULT' || v.version!==1 || v.cipher!=='AES-256-GCM') throw new Error('صيغة الخزنة غير معروفة');
    const key = await derive(pass, unb64(v.salt), ['decrypt']);
    return crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(v.iv)}, key, unb64(v.payload));
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download=name; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  async function localSnapshot() {
    const records = {};
    for (const k of keys()) records[k] = localStorage.getItem(k);
    return new Blob([JSON.stringify({format:'VOCTECH-LOCALSTORAGE-SNAPSHOT',version:1,createdAt:stamp(),origin:location.origin,records},null,2)],{type:'application/json'});
  }
  async function encryptSnapshot(pass) {
    const blob = await localSnapshot();
    const file = new File([blob], 'voctech-local-snapshot.json', {type:'application/json'});
    return encryptFile(file, pass);
  }
  function setCurtain(on) {
    document.documentElement.classList.toggle('omega-curtain', !!on);
    const b=$('omega-curtain-state'); if(b) b.textContent=on?'الشاشة مستترة':'الشاشة ظاهرة';
    log(on?'تم تفعيل ستارة الخصوصية':'تم إلغاء ستارة الخصوصية');
  }
  function render() {
    if ($('omega-security-console')) return;
    const panel=document.createElement('section'); panel.id='omega-security-console'; panel.dir='rtl';
    panel.innerHTML=`<div class="omega-shell"><header class="omega-head"><div><small>VOCTECH // GAMMA OMEGA-4D</small><h2>مركز السيادة الرقمية</h2><p>الأمن يبدأ من تقليل البيانات المكشوفة، لا من شكل القفل.</p></div><button id="omega-close" aria-label="إغلاق">×</button></header>
    <div class="omega-grid"><article class="omega-card omega-hero"><span class="omega-orbit">◈</span><div><b>درع الخصوصية</b><p>التحكم في ظهور الشاشة وتصدير نسخة مشفرة محلياً.</p><button id="omega-curtain">تفعيل ستارة الخصوصية</button></div></article>
    <article class="omega-card"><small>01 / تشفير الملفات</small><h3>خزنة AES-256-GCM</h3><p>تشفير ملف تختاره بكلمة مرور لا تُحفظ داخل التطبيق.</p><input id="omega-file" type="file"><input id="omega-pass" type="password" autocomplete="new-password" placeholder="كلمة مرور قوية للخزنة"><button id="omega-encrypt">شفّر الملف ونزّل الخزنة</button></article>
    <article class="omega-card"><small>02 / استعادة ملف مشفر</small><h3>فتح خزنة OMEGA</h3><p>فك تشفير ملف خزنة سبق إنشاؤه، ثم تنزيل الملف الأصلي. لا يتم استيراد البيانات تلقائياً إلى التطبيق.</p><input id="omega-vault-file" type="file" accept=".omega-vault,.json,application/json"><input id="omega-vault-pass" type="password" autocomplete="current-password" placeholder="كلمة مرور الخزنة"><button id="omega-decrypt">افتح الخزنة ونزّل الملف</button></article>
    <article class="omega-card"><small>03 / نسخة البيانات المحلية</small><h3>نسخة احتياطية مشفرة</h3><p>تلتقط مفاتيح localStorage فقط. لا تشمل IndexedDB أو المرفقات أو بيانات Firebase.</p><input id="omega-snap-pass" type="password" autocomplete="new-password" placeholder="كلمة مرور النسخة"><button id="omega-snapshot">أنشئ نسخة مشفرة</button></article>
    <article class="omega-card"><small>04 / فحص السطح</small><h3>مرآة المخاطر</h3><div id="omega-scan-result">جارٍ الفحص…</div><button id="omega-rescan">إعادة الفحص</button></article>
    <article class="omega-card"><small>05 / سجل الجلسة</small><h3>أثر محلي</h3><p>سجل تشخيصي لهذه الجلسة فقط، وليس دليلاً غير قابل للتلاعب.</p><div id="omega-sec-log" class="omega-log" aria-live="polite"></div></article></div>
    <footer>تنبيه هندسي: تشفير ملف التصدير لا يعني أن قاعدة بيانات التطبيق الحية مشفرة. لا ترفع الخزنة أو كلمة مرورها إلى أي جهة.</footer></div>`;
    document.body.appendChild(panel);
    $('omega-close').onclick=()=>panel.classList.remove('open');
    $('omega-curtain').onclick=()=>setCurtain(!document.documentElement.classList.contains('omega-curtain'));
    $('omega-encrypt').onclick=async()=>{try{const f=$('omega-file').files[0],p=$('omega-pass').value;if(!f||p.length<14)throw new Error('اختر ملفاً واستخدم كلمة مرور من 14 محرفاً على الأقل');$('omega-encrypt').disabled=true;const v=await encryptFile(f,p);download(new Blob([JSON.stringify(v)],{type:'application/vnd.gamma.vault+json'}),f.name+'.omega-vault');$('omega-pass').value='';log('اكتمل تشفير ملف محلياً');}catch(e){alert(e.message||'فشل التشفير');}finally{$('omega-encrypt').disabled=false;}};
    $('omega-decrypt').onclick=async()=>{try{const f=$('omega-vault-file').files[0],p=$('omega-vault-pass').value;if(!f||!p)throw new Error('اختر ملف الخزنة وأدخل كلمة المرور');$('omega-decrypt').disabled=true;const v=JSON.parse(await f.text());const plain=await decryptVault(v,p);download(new Blob([plain],{type:v.fileType||'application/octet-stream'}),v.fileName||'omega-restored.bin');$('omega-vault-pass').value='';log('تم فك خزنة وتنزيل الملف محلياً');}catch(e){alert('تعذر فتح الخزنة: كلمة المرور خاطئة أو الملف تالف.');}finally{$('omega-decrypt').disabled=false;}};
    $('omega-snapshot').onclick=async()=>{try{const p=$('omega-snap-pass').value;if(p.length<14)throw new Error('كلمة المرور يجب ألا تقل عن 14 محرفاً');$('omega-snapshot').disabled=true;const v=await encryptSnapshot(p);download(new Blob([JSON.stringify(v)],{type:'application/vnd.gamma.vault+json'}),'VOCTECH-LOCAL-SNAPSHOT.omega-vault');$('omega-snap-pass').value='';log('تم إنشاء نسخة localStorage مشفرة');}catch(e){alert(e.message||'فشل إنشاء النسخة');}finally{$('omega-snapshot').disabled=false;}};
    $('omega-rescan').onclick=scan; scan();
  }
  function scan() {
    const external=[...document.scripts].map(s=>s.src).filter(Boolean).filter(u=>new URL(u,location.href).origin!==location.origin);
    const cloud=window.gammaV130AI?.getConfig?.();
    const items=[`<b>${keys().length}</b> مفتاحاً في localStorage (غير مشفر تلقائياً)`,`${external.length} موارد JavaScript خارجية محمّلة`,cloud?.mode==='cloud'?'محرك Gamma مضبوط على السحابة':'محرك Gamma مضبوط محلياً',`HTTPS: ${location.protocol==='https:'?'نعم':'لا'}`,`WebCrypto: ${!!(crypto?.subtle)}`];
    const el=$('omega-scan-result'); if(el) el.innerHTML=items.map(x=>`<div class="omega-risk">◇ ${x}</div>`).join('');
  }
  function open(){render();$('omega-security-console').classList.add('open');}
  window.GAMMA_OMEGA_SECURITY={open,setCurtain,encryptFile,decryptVault,scan};
  document.addEventListener('DOMContentLoaded',()=>{
    const b=document.createElement('button');b.id='omega-security-trigger';b.type='button';b.textContent='◈';b.title='مركز السيادة الرقمية';b.onclick=open;document.body.appendChild(b);
    document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='l'){e.preventDefault();setCurtain(!document.documentElement.classList.contains('omega-curtain'));}});
    log('بدأت جلسة GAMMA OMEGA');
  });
})();
