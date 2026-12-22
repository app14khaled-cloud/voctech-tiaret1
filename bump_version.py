#!/usr/bin/env python3
"""استعمال:  python3 tools/bump_version.py 122 ["ملاحظة قصيرة"]
يحدّث في خطوة واحدة: version.json • ثابت VERSION في gamma-v121-version-guard.js • اسم كاش sw.js — فلا يبقى رقم قديم في أي مكان."""
import sys, re, json, datetime, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
if len(sys.argv) < 2 or not sys.argv[1].isdigit(): sys.exit(__doc__)
v, today, note = sys.argv[1], datetime.date.today().isoformat(), (sys.argv[2] if len(sys.argv) > 2 else "")
json.dump({"version": v, "build": today, "notes": note}, open("version.json", "w", encoding="utf-8"), ensure_ascii=False)
g = open("gamma-v121-version-guard.js", encoding="utf-8").read()
g, n1 = re.subn(r'const VERSION = "\d+", BUILD = "[\d-]+";', f'const VERSION = "{v}", BUILD = "{today}";', g); open("gamma-v121-version-guard.js", "w", encoding="utf-8").write(g)
s = open("sw.js", encoding="utf-8").read(); s, n2 = re.subn(r"pwa-v\d+", f"pwa-v{v}", s); open("sw.js", "w", encoding="utf-8").write(s)
print(f"تم: الإصدار {v} بتاريخ {today} | guard:{n1} sw:{n2}" + ("" if n1 and n2 else "  ⚠ تحقق من الملفات"))
