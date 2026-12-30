import argparse, ast, collections, hashlib, html, json, pathlib, shutil, sys, zipfile

SKIP={'.git','.venv','venv','__pycache__','node_modules','.idea','.DS_Store'}
LIMIT=5000
MAXSIZE=30*1024*1024

def sha(data): return hashlib.sha256(data).hexdigest()
def inventory(root):
    root=pathlib.Path(root).resolve()
    if not root.is_dir(): raise ValueError('المصدر يجب أن يكون مجلدًا.')
    for p in sorted(root.rglob('*')):
        if p.is_symlink() or not p.is_file() or any(part in SKIP for part in p.relative_to(root).parts): continue
        if p.stat().st_size>MAXSIZE: continue
        yield p.relative_to(root).as_posix(),p.read_bytes()

def read_project(path):
    path=pathlib.Path(path)
    if path.is_dir(): items=inventory(path)
    elif path.suffix.lower()=='.zip':
        def zitems():
            with zipfile.ZipFile(path) as z:
                for i in z.infolist():
                    parts=pathlib.PurePosixPath(i.filename).parts
                    if i.is_dir() or i.file_size>MAXSIZE or i.flag_bits & 1 or not parts or any(p in SKIP or p=='..' for p in parts) or i.filename.startswith('/'): continue
                    yield i.filename,z.read(i)
        items=zitems()
    else: raise ValueError('اختر مجلدًا أو ملف ZIP.')
    count=0
    for item in items:
        count+=1
        if count>LIMIT: raise ValueError('عدد الملفات يتجاوز الحد الآمن.')
        yield item

def inspect_python(name,data):
    result={'functions':[],'classes':[],'imports':[],'algorithms':[],'warnings':[],'complexity_hints':[],'metrics':{}}
    try: tree=ast.parse(data.decode('utf-8-sig'),filename=name)
    except (UnicodeError,SyntaxError) as e:
        result['warnings'].append('تعذر تحليل Python: '+str(e)); return result
    nodes=list(ast.walk(tree)); result['metrics']={'functions':sum(isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef)) for n in nodes),'branches':sum(isinstance(n,(ast.If,ast.Match)) for n in nodes),'loops':sum(isinstance(n,(ast.For,ast.While,ast.AsyncFor)) for n in nodes),'exceptions':sum(isinstance(n,ast.Try) for n in nodes)}
    for n in nodes:
        if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef)):
            result['functions'].append({'name':n.name,'line':n.lineno,'arguments':[a.arg for a in n.args.args],'doc':ast.get_docstring(n) or ''})
            if any(isinstance(c,ast.Call) and isinstance(c.func,ast.Name) and c.func.id==n.name for c in ast.walk(n)):
                result['algorithms'].append({'type':'recursion','line':n.lineno,'note':'استدعاء ذاتي محتمل؛ يلزم التحقق من شرط التوقف.'})
        elif isinstance(n,ast.ClassDef): result['classes'].append({'name':n.name,'line':n.lineno})
        elif isinstance(n,ast.Import): result['imports'].extend(a.name for a in n.names)
        elif isinstance(n,ast.ImportFrom): result['imports'].append(n.module or '')
        elif isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id in ('eval','exec'):
            result['warnings'].append(f'السطر {n.lineno}: استدعاء {n.func.id} يحتاج مراجعة أمنية.')
    for n in nodes:
        if isinstance(n,(ast.For,ast.While,ast.AsyncFor)):
            nested=sum(isinstance(x,(ast.For,ast.While,ast.AsyncFor)) for x in ast.walk(n))-1
            if nested: result['complexity_hints'].append({'line':n.lineno,'note':f'حلقات متداخلة ({nested} داخلية)؛ قد تزيد الكلفة حسب المدخلات.'})
        if isinstance(n,ast.ExceptHandler) and n.type is None: result['warnings'].append(f'السطر {n.lineno}: except عام قد يخفي الأخطاء.')
    result['imports']=sorted(set(result['imports']))
    return result

def analyze(path):
    records=[]; total=0
    for name,data in read_project(path):
        total+=len(data); entry={'path':name,'bytes':len(data),'sha256':sha(data),'language':pathlib.Path(name).suffix.lower().lstrip('.') or 'unknown'}
        if name.endswith('.py'): entry['static_analysis']=inspect_python(name,data)
        records.append(entry)
    return {'tool':'AlgoScope Ultimate','version':'2.0.0','method':'static analysis only; no code execution','summary':{'files':len(records),'bytes':total,'python_files':sum(r['path'].endswith('.py') for r in records)},'files':records,'limitations':['التحليل استرشادي ولا يثبت السلوك أثناء التشغيل.','لا يمكن استعادة الشيفرة الأصلية لبرنامج مغلق من دون مصدره.']}

def compare(a,b):
    left={n:sha(d) for n,d in read_project(a)}; right={n:sha(d) for n,d in read_project(b)}
    return {'identical':left==right,'added':sorted(right.keys()-left.keys()),'removed':sorted(left.keys()-right.keys()),'modified':sorted(n for n in left.keys()&right.keys() if left[n]!=right[n]),'unchanged':sum(left[n]==right[n] for n in left.keys()&right.keys())}

def clone(src,dst):
    dst=pathlib.Path(dst).resolve(); src=pathlib.Path(src).resolve()
    if dst.exists(): raise ValueError('الوجهة موجودة مسبقًا، اختر مجلدًا جديدًا.')
    if src.is_dir() and (src==dst or src in dst.parents or dst in src.parents): raise ValueError('يجب أن تكون الوجهة مستقلة عن المصدر.')
    entries=list(read_project(src)); dst.mkdir(parents=True)
    for name,data in entries:
        target=dst.joinpath(*pathlib.PurePosixPath(name).parts)
        if not target.resolve().is_relative_to(dst): raise ValueError('مسار غير آمن داخل الأرشيف.')
        target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(data)
    return compare(src,dst)

def render(report):
    esc=lambda v:html.escape(str(v))
    rows=[]
    for f in report['files']:
        detail=f.get('static_analysis',{})
        m=detail.get('metrics',{})
        rows.append('<tr><td>'+esc(f['path'])+'</td><td>'+esc(f['language'])+'</td><td>'+esc(f['bytes'])+'</td><td>'+esc(m.get('functions',''))+'</td><td>'+esc(m.get('loops',''))+'</td><td>'+esc('; '.join(detail.get('warnings',[])))+'</td></tr>')
    return '''<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>تقرير AlgoScope</title><style>body{font:16px system-ui;background:#0d1425;color:#eef4ff;max-width:1100px;margin:auto;padding:24px}h1{color:#7de0d0}table{border-collapse:collapse;width:100%}td,th{padding:12px;border-bottom:1px solid #33445e;text-align:right;overflow-wrap:anywhere}tr:nth-child(even){background:#17233a}.box{background:#17233a;border-radius:16px;padding:18px;margin:18px 0}small{color:#b9c6da}</style><h1>🔬 AlgoScope Ultimate</h1><div class="box"><h2>ملخص</h2><p>الملفات: '''+esc(report['summary']['files'])+' | ملفات Python: '+esc(report['summary']['python_files'])+' | الحجم بالبايت: '+esc(report['summary']['bytes'])+'''</p><small>تحليل ثابت دون تشغيل ملفات المشروع. الاستنتاجات تقريبية.</small></div><div class="box"><h2>الملفات</h2><table><thead><tr><th>الملف</th><th>النوع</th><th>الحجم</th><th>الدوال</th><th>الحلقات</th><th>ملاحظات</th></tr></thead><tbody>'''+''.join(rows)+'''</tbody></table></div></html>'''

def main():
    p=argparse.ArgumentParser(description='AlgoScope Ultimate: تحليل ونسخ ومقارنة مشروعاتك')
    sub=p.add_subparsers(dest='command',required=True)
    a=sub.add_parser('analyze'); a.add_argument('source'); a.add_argument('-o','--output',default='report.json'); a.add_argument('--html',default='report.html')
    c=sub.add_parser('clone'); c.add_argument('source'); c.add_argument('destination')
    d=sub.add_parser('compare'); d.add_argument('original'); d.add_argument('copy')
    args=p.parse_args()
    try:
        if args.command=='analyze':
            report=analyze(args.source); pathlib.Path(args.output).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8'); pathlib.Path(args.html).write_text(render(report),encoding='utf-8'); print('تم إنشاء:',args.output,'و',args.html)
        elif args.command=='clone': print(json.dumps(clone(args.source,args.destination),ensure_ascii=False,indent=2))
        else: print(json.dumps(compare(args.original,args.copy),ensure_ascii=False,indent=2))
    except (OSError,ValueError,zipfile.BadZipFile) as e: p.exit(1,'خطأ: '+str(e)+'\n')
if __name__=='__main__': main()
