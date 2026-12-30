#!/usr/bin/env python3
"""AlgoScope Clone: analyze and reproduce an authorized source project."""
import argparse, ast, hashlib, json, pathlib, shutil, sys

EXCLUDED = {'.git', '.venv', 'venv', '__pycache__', 'node_modules', '.idea'}
MAX_FILES = 5000
MAX_FILE_SIZE = 30 * 1024 * 1024

def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()

def files(root):
    count = 0
    for p in sorted(root.rglob('*')):
        if p.is_symlink() or not p.is_file() or any(x in EXCLUDED for x in p.relative_to(root).parts):
            continue
        if p.stat().st_size > MAX_FILE_SIZE:
            continue
        count += 1
        if count > MAX_FILES:
            raise ValueError('تجاوز المشروع الحد الأقصى لعدد الملفات.')
        yield p

def analyze(path):
    report = {'files': [], 'python_functions': [], 'python_classes': [], 'observations': []}
    for p in files(path):
        rel = p.relative_to(path).as_posix()
        report['files'].append({'path': rel, 'sha256': digest(p), 'bytes': p.stat().st_size})
        if p.suffix != '.py':
            continue
        try:
            tree = ast.parse(p.read_text(encoding='utf-8'))
        except (SyntaxError, UnicodeError):
            continue
        for n in ast.walk(tree):
            if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
                report['python_functions'].append({'file': rel, 'name': n.name, 'line': n.lineno})
            if isinstance(n, ast.ClassDef):
                report['python_classes'].append({'file': rel, 'name': n.name, 'line': n.lineno})
        if any(isinstance(n, (ast.For, ast.While)) for n in ast.walk(tree)):
            report['observations'].append(f'{rel}: توجد حلقات تكرار؛ راجع التعقيد وشروط التوقف.')
    return report

def main():
    ap = argparse.ArgumentParser(description='نسخ مشروع مصدر تملك حق استخدامه، وتحليله والتحقق من مطابقته')
    ap.add_argument('source', help='مجلد المشروع الأصلي')
    ap.add_argument('destination', help='مجلد جديد للنسخة')
    args = ap.parse_args()
    src = pathlib.Path(args.source).expanduser().resolve()
    dst = pathlib.Path(args.destination).expanduser().resolve()
    if not src.is_dir():
        ap.error('المصدر يجب أن يكون مجلد مشروع موجودًا.')
    if src == dst or src in dst.parents or dst in src.parents:
        ap.error('اختر مجلد وجهة مستقلًا خارج المشروع الأصلي.')
    if dst.exists():
        ap.error('مجلد الوجهة موجود بالفعل؛ اختر اسمًا جديدًا لتجنب الكتابة فوق ملفاتك.')
    try:
        source_report = analyze(src)
        dst.mkdir(parents=True)
        for item in source_report['files']:
            rel = pathlib.PurePosixPath(item['path'])
            target = dst.joinpath(*rel.parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src.joinpath(*rel.parts), target)
        mismatches = []
        for item in source_report['files']:
            target = dst.joinpath(*pathlib.PurePosixPath(item['path']).parts)
            if digest(target) != item['sha256']:
                mismatches.append(item['path'])
        report = {
            'status': 'مطابقة الملفات المنسوخة' if not mismatches else 'اختلافات مكتشفة',
            'verified_files': len(source_report['files']) - len(mismatches),
            'mismatches': mismatches,
            'analysis': source_report,
            'limitations': 'التحقق يقارن محتوى الملفات المنسوخة فقط؛ لا يضمن تطابق السلوك وقت التشغيل أو وجود التبعيات أو صلاحية التراخيص.'
        }
        report_path = dst.parent / (dst.name + '_analysis.json')
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
        print('اكتمل:', report['status'])
        print('الملفات المتطابقة:', report['verified_files'])
        print('النسخة:', dst)
        print('التقرير:', report_path)
    except (OSError, ValueError) as e:
        print('خطأ:', e, file=sys.stderr)
        sys.exit(1)

if __name__ == '__main__':
    main()
