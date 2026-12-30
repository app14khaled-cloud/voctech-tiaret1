"""Infer a starter GENESIS schema from Python dataclasses and typed classes, without executing source."""
import argparse, ast, json, pathlib, re
from .__main__ import read_project
from .genesis import validate

def field_type(annotation):
    text=ast.unparse(annotation) if annotation else ''
    if 'bool' in text:return 'checkbox'
    if 'int' in text or 'float' in text or 'Decimal' in text:return 'number'
    if 'date' in text:return 'date'
    return 'text'

def infer(source):
    collections=[];used=set();evidence=[]
    for name,blob in read_project(source):
        if not name.endswith('.py'):continue
        try:tree=ast.parse(blob.decode('utf-8-sig'),filename=name)
        except (UnicodeError,SyntaxError):continue
        for node in ast.walk(tree):
            if not isinstance(node,ast.ClassDef):continue
            decorators={ast.unparse(d).split('(')[0].split('.')[-1] for d in node.decorator_list}
            if 'dataclass' not in decorators:continue
            fields=[];ids=set()
            for item in node.body:
                if not isinstance(item,ast.AnnAssign) or not isinstance(item.target,ast.Name):continue
                ident=re.sub('[^a-z0-9_]','_',item.target.id.lower())
                if not re.fullmatch('[a-z][a-z0-9_]{0,30}',ident) or ident in ids:continue
                ids.add(ident);fields.append({'id':ident,'label':item.target.id,'type':field_type(item.annotation)})
            cid=re.sub('[^a-z0-9_]','_',node.name.lower())[:31]
            if not fields or cid in used or not re.fullmatch('[a-z][a-z0-9_]{0,30}',cid):continue
            used.add(cid);collections.append({'id':cid,'label':node.name,'fields':fields[:20]})
            evidence.append({'file':name,'class':node.name,'line':node.lineno,'inference':'dataclass annotated fields'})
            if len(collections)>=12:break
        if len(collections)>=12:break
    if not collections:raise ValueError('لم تُكتشف dataclasses مناسبة. أنشئ ملف مواصفات يدويًا.')
    spec={'title':'تطبيق مستنتج من نماذج البيانات','collections':collections}
    validate(spec)
    return {'spec':spec,'evidence':evidence,'warning':'هذه نقطة انطلاق مستنتجة من أنواع الحقول فقط؛ لا تستنتج منطق العمل أو واجهات التطبيق الأصلي.'}

def main():
    p=argparse.ArgumentParser(description='استنتاج مواصفات GENESIS من Python dataclasses دون تنفيذ المصدر')
    p.add_argument('source');p.add_argument('-o','--output',default='inferred_spec.json');a=p.parse_args()
    try:
        result=infer(a.source)
        pathlib.Path(a.output).write_text(json.dumps(result['spec'],ensure_ascii=False,indent=2),encoding='utf-8')
        pathlib.Path(a.output+'.evidence.json').write_text(json.dumps({'evidence':result['evidence'],'warning':result['warning']},ensure_ascii=False,indent=2),encoding='utf-8')
        print('تم إنشاء:',a.output)
    except (OSError,ValueError) as e:p.exit(1,'خطأ: '+str(e)+'\n')
if __name__=='__main__':main()
