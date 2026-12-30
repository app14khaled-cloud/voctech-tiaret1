"""GENESIS: generate a working, offline CRUD web app from a user-owned behavior specification."""
import argparse, html, json, pathlib, re

def validate(spec):
    if not isinstance(spec,dict):raise ValueError('المواصفات يجب أن تكون كائن JSON.')
    title=spec.get('title','تطبيقي')
    if not isinstance(title,str) or not 1<=len(title)<=100:raise ValueError('عنوان غير صالح')
    collections=spec.get('collections')
    if not isinstance(collections,list) or not 1<=len(collections)<=12:raise ValueError('يلزم تحديد 1 إلى 12 مجموعة بيانات.')
    used=set()
    for c in collections:
        if not isinstance(c,dict):raise ValueError('مجموعة غير صالحة')
        ident=c.get('id','')
        if not isinstance(ident,str) or not re.fullmatch('[a-z][a-z0-9_]{0,30}',ident) or ident in used:raise ValueError('معرّف مجموعة غير صالح أو مكرر')
        used.add(ident)
        if not isinstance(c.get('label'),str) or not c['label'].strip():raise ValueError('اسم المجموعة مطلوب')
        fields=c.get('fields')
        if not isinstance(fields,list) or not 1<=len(fields)<=20:raise ValueError('كل مجموعة تحتاج 1 إلى 20 حقلاً')
        fieldids=set()
        for f in fields:
            if not isinstance(f,dict):raise ValueError('حقل غير صالح')
            key=f.get('id','')
            if not isinstance(key,str) or not re.fullmatch('[a-z][a-z0-9_]{0,30}',key) or key in fieldids:raise ValueError('معرف حقل غير صالح أو مكرر')
            fieldids.add(key)
            if f.get('type','text') not in ('text','number','date','email','textarea','checkbox'):raise ValueError('نوع حقل غير مدعوم')
            if not isinstance(f.get('label'),str) or not f['label'].strip():raise ValueError('اسم الحقل مطلوب')
    return spec

TEMPLATE='''<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>__TITLE__</title><style>
:root{color-scheme:dark;font-family:system-ui}*{box-sizing:border-box}body{margin:0;background:#0a1020;color:#edf5ff}header{background:linear-gradient(110deg,#1a3462,#135a62);padding:30px 5vw}h1{margin:0;font-size:clamp(24px,4vw,42px)}header p{color:#d5e8f4}.shell{max-width:1200px;margin:auto;padding:24px}.toolbar,.actions{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0}button,input,select,textarea{font:inherit;border-radius:10px;padding:11px;border:1px solid #4b6480}button{background:#2b72a3;color:white;cursor:pointer}button:hover{background:#3489c3}button:focus-visible,input:focus-visible{outline:3px solid #61e3c6}input,select,textarea{background:#14233a;color:#fff;min-width:0}input[type=checkbox]{width:20px}label{display:flex;flex-direction:column;gap:6px;font-weight:600}form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;background:#14233a;padding:20px;border-radius:18px}form .actions{grid-column:1/-1}.card{background:#14233a;border-radius:18px;padding:18px;margin:20px 0;overflow:auto}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #344c68;padding:12px;text-align:right}td{overflow-wrap:anywhere}small,.muted{color:#b9cadd}#notice{min-height:24px;color:#7ff0d1}.danger{background:#9b3851}.secondary{background:#41536e}@media(max-width:500px){.shell{padding:12px}th,td{padding:7px}}
</style></head><body><header><h1 id="title"></h1><p>تطبيق محلي مستقل، البيانات محفوظة في متصفحك فقط</p></header><main class="shell"><div class="toolbar"><label>القسم<select id="collection"></select></label><label>بحث<input id="search" placeholder="ابحث في السجلات"></label></div><section class="card"><h2 id="formtitle">إضافة سجل</h2><form id="form"></form></section><section class="card"><div class="actions"><button id="export" type="button">تصدير JSON</button><button id="import" type="button">استيراد JSON</button><input id="upload" type="file" accept="application/json,.json" hidden></div><div id="notice" role="status" aria-live="polite"></div><div id="records"></div></section></main><script>
'use strict';const SPEC=__SPEC__;const KEY='genesis-v5-'+SPEC.collections.map(x=>x.id).join('-');const $=id=>document.getElementById(id);let db={},active=SPEC.collections[0].id,edit=null;
function notice(t){$('notice').textContent=t}function load(){try{const d=JSON.parse(localStorage.getItem(KEY)||'{}');db=d&&typeof d==='object'&&!Array.isArray(d)?d:{}}catch(e){db={}}for(const c of SPEC.collections)if(!Array.isArray(db[c.id]))db[c.id]=[]}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch(e){notice('تعذر الحفظ. تحقق من مساحة التخزين أو إعدادات المتصفح.');return false}}
function element(tag,text){const x=document.createElement(tag);if(text!==undefined)x.textContent=String(text);return x}
function fields(){return SPEC.collections.find(c=>c.id===active).fields}
function renderForm(){const form=$('form');form.replaceChildren();$('formtitle').textContent=edit===null?'إضافة سجل':'تعديل سجل';const row=edit===null?{}:(db[active].find(x=>x._id===edit)||{});for(const f of fields()){const label=element('label',f.label);const input=element(f.type==='textarea'?'textarea':'input');input.name=f.id;if(f.type!=='textarea')input.type=f.type;input.required=!!f.required&&f.type!=='checkbox';if(f.type==='checkbox')input.checked=!!row[f.id];else input.value=row[f.id]??'';label.append(input);form.append(label)}const actions=element('div');actions.className='actions';const submit=element('button',edit===null?'إضافة':'حفظ التعديل');submit.type='submit';actions.append(submit);if(edit!==null){const cancel=element('button','إلغاء');cancel.type='button';cancel.className='secondary';cancel.addEventListener('click',()=>{edit=null;renderForm()});actions.append(cancel)}form.append(actions)}
function renderRows(){const box=$('records');box.replaceChildren();const c=SPEC.collections.find(x=>x.id===active);const query=$('search').value.toLocaleLowerCase();const rows=db[active].filter(r=>c.fields.some(f=>String(r[f.id]??'').toLocaleLowerCase().includes(query)));const heading=element('p',`السجلات: ${rows.length} من ${db[active].length}`);box.append(heading);if(!rows.length){box.append(element('p','لا توجد سجلات مطابقة.'));return}const table=element('table'),thead=element('thead'),tr=element('tr');for(const f of c.fields)tr.append(element('th',f.label));tr.append(element('th','الإجراءات'));thead.append(tr);table.append(thead);const tbody=element('tbody');for(const row of rows){const line=element('tr');for(const f of c.fields)line.append(element('td',f.type==='checkbox'?(row[f.id]?'نعم':'لا'):(row[f.id]??'')));const cell=element('td');const editButton=element('button','تعديل');editButton.type='button';editButton.addEventListener('click',()=>{edit=row._id;renderForm();window.scrollTo({top:0,behavior:'smooth'})});const del=element('button','حذف');del.type='button';del.className='danger';del.addEventListener('click',()=>{if(confirm('هل تريد حذف السجل؟')){db[active]=db[active].filter(x=>x._id!==row._id);save();if(edit===row._id)edit=null;renderForm();renderRows()}});cell.append(editButton,' ',del);line.append(cell);tbody.append(line)}table.append(tbody);box.append(table)}
$('form').addEventListener('submit',e=>{e.preventDefault();const data={};for(const f of fields()){const input=$('form').elements.namedItem(f.id);data[f.id]=f.type==='checkbox'?input.checked:(f.type==='number'?(input.value===''?'':Number(input.value)):input.value)}if(edit===null){data._id=(globalThis.crypto&&crypto.randomUUID)?crypto.randomUUID():String(Date.now())+'-'+Math.random().toString(36).slice(2);db[active].push(data)}else{const index=db[active].findIndex(x=>x._id===edit);if(index<0){notice('السجل لم يعد موجودًا');return}db[active][index]={...data,_id:edit}}if(save()){edit=null;renderForm();renderRows();notice('تم حفظ السجل')}});
$('collection').addEventListener('change',e=>{active=e.target.value;edit=null;$('search').value='';renderForm();renderRows()});$('search').addEventListener('input',renderRows);
$('export').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({version:1,collections:db},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=element('a');a.href=url;a.download='genesis_backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
$('import').addEventListener('click',()=>$('upload').click());$('upload').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;if(file.size>5000000){notice('ملف الاستيراد كبير جدًا');return}try{const obj=JSON.parse(await file.text());if(obj.version!==1||!obj.collections||typeof obj.collections!=='object')throw Error('صيغة غير صالحة');const next={};for(const c of SPEC.collections){const rows=obj.collections[c.id];if(!Array.isArray(rows)||rows.length>20000)throw Error('بيانات غير صالحة');next[c.id]=rows.map(r=>{if(!r||typeof r!=='object'||typeof r._id!=='string')throw Error('سجل غير صالح');const o={_id:r._id};for(const f of c.fields){const v=r[f.id];o[f.id]=f.type==='checkbox'?!!v:(typeof v==='string'||typeof v==='number'?v:'')}return o})}if(confirm('سيستبدل الاستيراد جميع السجلات الحالية. متابعة؟')){db=next;save();edit=null;renderForm();renderRows();notice('تم الاستيراد')}}catch(err){notice('فشل الاستيراد: '+err.message)}finally{e.target.value=''}});
$('title').textContent=SPEC.title;for(const c of SPEC.collections){const o=element('option',c.label);o.value=c.id;$('collection').append(o)}load();renderForm();renderRows();
</script></body></html>'''

def generate(spec,destination):
    validate(spec)
    out=pathlib.Path(destination)
    if out.exists():raise ValueError('الوجهة موجودة؛ اختر مجلدًا جديدًا.')
    out.mkdir(parents=True)
    safe_json=json.dumps(spec,ensure_ascii=False).replace('<','\\u003c').replace('>','\\u003e').replace('&','\\u0026')
    result=TEMPLATE.replace('__TITLE__',html.escape(spec['title'])).replace('__SPEC__',safe_json)
    (out/'index.html').write_text(result,encoding='utf-8')
    (out/'spec.json').write_text(json.dumps(spec,ensure_ascii=False,indent=2),encoding='utf-8')
    (out/'README_AR.txt').write_text('افتح index.html في المتصفح. يعمل محليًا دون خادم. البيانات تحفظ في localStorage داخل المتصفح. استخدم زر تصدير JSON للاحتفاظ بنسخة احتياطية. لا تستخدمه لبيانات شديدة الحساسية.\n',encoding='utf-8')
    return out

def main():
    p=argparse.ArgumentParser(description='GENESIS: بناء تطبيق ويب يعمل دون اتصال من مواصفات JSON')
    p.add_argument('spec');p.add_argument('output')
    a=p.parse_args()
    try:
        spec=json.loads(pathlib.Path(a.spec).read_text(encoding='utf-8'))
        print('تم بناء التطبيق:',generate(spec,a.output))
    except (OSError,ValueError,json.JSONDecodeError) as e:p.exit(1,'خطأ: '+str(e)+'\n')
if __name__=='__main__':main()
