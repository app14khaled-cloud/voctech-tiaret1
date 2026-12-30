"""Titan 4: deterministic source analysis, API contracts, complexity and dependency diagrams."""
import argparse, ast, collections, html, json, pathlib
from .__main__ import read_project

def complexity(fn):
    branches=(ast.If,ast.For,ast.AsyncFor,ast.While,ast.ExceptHandler,ast.IfExp,ast.Assert,ast.Match,ast.comprehension)
    return 1+sum(isinstance(n,branches) for n in ast.walk(fn) if n is not fn)

def audit(path):
    results=[]; dependencies=collections.Counter(); totals=collections.Counter()
    for name,blob in read_project(path):
        if not name.endswith('.py'):continue
        try:tree=ast.parse(blob.decode('utf-8-sig'),filename=name)
        except (SyntaxError,UnicodeError) as e:
            results.append({'file':name,'parse_error':str(e)});continue
        functions=[]; alerts=[]; classes=[]
        for n in ast.walk(tree):
            if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef)):
                score=complexity(n);totals['functions']+=1
                args=[a.arg for a in n.args.posonlyargs+n.args.args+n.args.kwonlyargs]
                functions.append({'name':n.name,'line':n.lineno,'parameters':args,'async':isinstance(n,ast.AsyncFunctionDef),'cyclomatic_approx':score,'has_docstring':bool(ast.get_docstring(n)),'returns_annotated':n.returns is not None})
                if score>=12:alerts.append({'line':n.lineno,'level':'medium','issue':'دالة ذات تفرعات كثيرة؛ راجع إمكانية تقسيمها.'})
            elif isinstance(n,ast.ClassDef):classes.append({'name':n.name,'line':n.lineno,'methods':[x.name for x in n.body if isinstance(x,(ast.FunctionDef,ast.AsyncFunctionDef))]})
            elif isinstance(n,ast.Import):
                for a in n.names:dependencies[a.name.split('.')[0]]+=1
            elif isinstance(n,ast.ImportFrom) and n.module:dependencies[n.module.split('.')[0]]+=1
            elif isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id in ('eval','exec'):
                alerts.append({'line':n.lineno,'level':'review','issue':'استدعاء ديناميكي يحتاج مراجعة أمنية.'})
        totals['files']+=1;totals['alerts']+=len(alerts)
        results.append({'file':name,'functions':functions,'classes':classes,'alerts':alerts})
    return {'engine':'AlgoScope Titan 4.0','summary':dict(totals),'dependencies':dict(dependencies.most_common()),'modules':results,'disclaimer':'القياسات تقريبية من AST؛ لا تمثل تدقيقًا أمنيًا كاملًا أو تحليلًا لسلوك التشغيل.'}

def to_dot(audit_data):
    # DOT is a text graph description, not a generated visual background.
    lines=['digraph Architecture {','rankdir=LR;','node [shape=box,style=rounded];']
    for module in audit_data['modules']:
        name=module['file'];lines.append(json.dumps(name)+' [label='+json.dumps(name)+'];')
        for cls in module.get('classes',[]):
            ident=name+'::'+cls['name'];lines.append(json.dumps(ident)+' [label='+json.dumps(cls['name'])+'];')
            lines.append(json.dumps(name)+' -> '+json.dumps(ident)+';')
    lines.append('}');return '\n'.join(lines)

def to_markdown(data):
    lines=['# AlgoScope Titan: API Contract','',f"Python modules: {data['summary'].get('files',0)}",'','> هذه قائمة واجهات مستخرجة من المصدر وليست ضمانًا لسلوك التنفيذ.','']
    for m in data['modules']:
        lines.extend(['## '+m['file'],''])
        for f in m.get('functions',[]):lines.append('- `'+f['name']+'('+', '.join(f['parameters'])+')` | complexity≈'+str(f['cyclomatic_approx']))
        for c in m.get('classes',[]):lines.append('- class `'+c['name']+'` | methods: '+', '.join(c['methods']))
        lines.append('')
    return '\n'.join(lines)

def main():
    p=argparse.ArgumentParser(description='تحليل معمق للمصدر وإنتاج وثيقة API وملف DOT')
    p.add_argument('source');p.add_argument('--json',default='titan_audit.json');p.add_argument('--api',default='API_CONTRACT.md');p.add_argument('--dot',default='architecture.dot')
    a=p.parse_args()
    try:
        report=audit(a.source)
        pathlib.Path(a.json).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
        pathlib.Path(a.api).write_text(to_markdown(report),encoding='utf-8')
        pathlib.Path(a.dot).write_text(to_dot(report),encoding='utf-8')
        print('تم إنشاء:',a.json,a.api,a.dot)
    except (OSError,ValueError) as e:p.exit(1,'خطأ: '+str(e)+'\n')
if __name__=='__main__':main()
