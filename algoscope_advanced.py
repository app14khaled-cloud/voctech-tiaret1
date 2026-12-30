"""Advanced static project intelligence, source-based reconstruction blueprint and similarity analysis."""
import argparse, ast, collections, difflib, hashlib, html, json, pathlib, re
from .__main__ import read_project, inspect_python, sha

def project_model(source):
    data=list(read_project(source)); files={name:blob for name,blob in data}
    modules={n[:-3].replace('/','.') for n in files if n.endswith('.py')}
    nodes=[]; edges=[]; findings=[]; routes=[]; test_suggestions=[]
    for name,blob in data:
        item={'id':name,'bytes':len(blob),'hash':sha(blob),'type':pathlib.Path(name).suffix.lower()}
        nodes.append(item)
        if not name.endswith('.py'): continue
        try: tree=ast.parse(blob.decode('utf-8-sig'),filename=name)
        except (SyntaxError,UnicodeError): findings.append({'file':name,'kind':'parse','detail':'تعذر تحليل المصدر'}); continue
        functions={n.name:n for n in ast.walk(tree) if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef))}
        for n in ast.walk(tree):
            if isinstance(n,ast.Import):
                for a in n.names:
                    if a.name in modules: edges.append({'from':name,'to':a.name.replace('.','/')+'.py','kind':'import'})
            if isinstance(n,ast.ImportFrom) and n.module in modules:
                edges.append({'from':name,'to':n.module.replace('.','/')+'.py','kind':'import'})
            if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef)):
                calls=sorted({x.func.id for x in ast.walk(n) if isinstance(x,ast.Call) and isinstance(x.func,ast.Name)})
                for callee in calls:
                    if callee in functions: edges.append({'from':name+':'+n.name,'to':name+':'+callee,'kind':'call'})
                if n.name.startswith('test_'): routes.append({'file':name,'test':n.name})
                elif not n.name.startswith('_'): test_suggestions.append({'file':name,'function':n.name,'recommendation':'اختبر مدخلات عادية وحدية وغير صالحة، وقارن النتائج المتوقعة.'})
            if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id in ('eval','exec'):
                findings.append({'file':name,'line':n.lineno,'kind':'review','detail':'تنفيذ نصوص ديناميكية يحتاج مراجعة مصدر المدخلات.'})
            if isinstance(n,ast.ExceptHandler) and n.type is None:
                findings.append({'file':name,'line':n.lineno,'kind':'quality','detail':'التقاط استثناءات غير محددة.'})
    return {'engine':'AlgoScope Hyper 3.0','source':str(source),'files':nodes,'relationships':edges,'findings':findings,'existing_tests':routes,'test_suggestions':test_suggestions[:250], 'limits':'خريطة استدلالية من ملفات المصدر، وليست إثباتًا لتطابق الوظائف أو الأداء.'}

def similarity(source_a,source_b):
    a={n:d for n,d in read_project(source_a)}; b={n:d for n,d in read_project(source_b)}
    common=set(a)&set(b); exact=sum(a[n]==b[n] for n in common)
    changed=[]
    for name in sorted(common):
        if a[name]==b[name]:continue
        if name.endswith(('.py','.txt','.md','.json','.html','.css','.js')):
            left=a[name].decode('utf-8',errors='replace').splitlines();right=b[name].decode('utf-8',errors='replace').splitlines()
            score=round(difflib.SequenceMatcher(None,left[:3000],right[:3000],autojunk=True).ratio()*100,1)
            changed.append({'file':name,'approx_line_similarity_percent':score})
        else:changed.append({'file':name,'approx_line_similarity_percent':None})
    return {'same_paths':len(common),'exact_matches':exact,'only_left':sorted(set(a)-set(b)),'only_right':sorted(set(b)-set(a)),'changed':changed,'note':'تشابه النصوص لا يثبت تكافؤ السلوك أو الحقوق.'}

def blueprint(model):
    paths={x['id'] for x in model['files']}; recommendations=[]
    if any(x.endswith('.py') for x in paths):recommendations.append('احتفظ ببيئة Python واعتماديات المشروع واختبر نقاط الدخول.')
    if any(x.endswith(('requirements.txt','pyproject.toml')) for x in paths):recommendations.append('راجع الاعتماديات وثبّتها في بيئة معزولة قبل تشغيل النسخة.')
    if not any('test' in x.lower() for x in paths):recommendations.append('أنشئ اختبارات قبول وسلوك قبل إعادة بناء أي جزء.')
    recommendations+=['وثّق الواجهات العامة والمدخلات والمخرجات وحالات الخطأ.','لا تعتبر التشابه الشكلي دليلًا على تطابق الوظائف.']
    return {'goal':'مخطط إعادة بناء قانوني من شيفرة متاحة','components':model['files'],'dependency_edges':model['relationships'],'suggested_steps':recommendations,'verification':'استخدم اختبارات مستقلة مع بيانات مصرح بها؛ لا تفترض التكافؤ تلقائيًا.'}

def html_report(model):
    esc=lambda s:html.escape(str(s))
    rows=''.join('<tr><td>'+esc(x['id'])+'</td><td>'+str(x['bytes'])+'</td><td><code>'+esc(x['hash'][:12])+'</code></td></tr>' for x in model['files'])
    links=''.join('<li>'+esc(x['from'])+' → '+esc(x['to'])+' ('+esc(x['kind'])+')</li>' for x in model['relationships'][:200])
    issues=''.join('<li>'+esc(x.get('file'))+': '+esc(x['detail'])+'</li>' for x in model['findings'])
    return '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>AlgoScope Hyper</title><style>body{font-family:system-ui;background:#090e1e;color:#eaf2ff;max-width:1050px;margin:auto;padding:24px}h1{color:#62e7ca}section{background:#17213a;border-radius:16px;padding:20px;margin:20px 0}table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #354563;text-align:right;overflow-wrap:anywhere}code{color:#94d9ff}li{margin:8px 0}</style><h1>AlgoScope Hyper 3.0</h1><section><h2>ملفات المشروع: '+str(len(model['files']))+'</h2><table><tr><th>الملف</th><th>بايت</th><th>البصمة</th></tr>'+rows+'</table></section><section><h2>العلاقات: '+str(len(model['relationships']))+'</h2><ul>'+links+'</ul></section><section><h2>ملاحظات المراجعة</h2><ul>'+issues+'</ul></section><p>التحليل ثابت ولا يشغّل الشيفرة. لا يضمن مطابقة سلوك تطبيق مغلق.</p></html>'

def main():
    p=argparse.ArgumentParser(description='AlgoScope Hyper: هندسة المشروع والتشابه ومخطط إعادة البناء')
    sub=p.add_subparsers(dest='cmd',required=True)
    a=sub.add_parser('map');a.add_argument('source');a.add_argument('-o','--output',default='hyper_report.json');a.add_argument('--html',default='hyper_report.html')
    b=sub.add_parser('similarity');b.add_argument('source_a');b.add_argument('source_b');b.add_argument('-o','--output',default='similarity.json')
    c=sub.add_parser('blueprint');c.add_argument('source');c.add_argument('-o','--output',default='blueprint.json')
    args=p.parse_args()
    try:
        if args.cmd=='similarity': result=similarity(args.source_a,args.source_b)
        else:
            model=project_model(args.source)
            result=blueprint(model) if args.cmd=='blueprint' else model
            if args.cmd=='map':pathlib.Path(args.html).write_text(html_report(model),encoding='utf-8')
        pathlib.Path(args.output).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
        print('تم إنشاء التقرير:',args.output)
    except (OSError,ValueError) as e:p.exit(1,'خطأ: '+str(e)+'\n')
if __name__=='__main__':main()
