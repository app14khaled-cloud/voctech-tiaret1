#!/usr/bin/env python3
"""Automated smoke-test suite for VOCTECH V107."""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
errors = []

def check(cond, msg):
    if not cond:
        errors.append(msg)
        print(f"FAIL: {msg}")
    else:
        print(f"OK: {msg}")

# 1. JS syntax checks
js_files = sorted(f for f in os.listdir(ROOT) if f.endswith(".js"))
for f in js_files:
    p = os.path.join(ROOT, f)
    r = subprocess.run(["node", "--check", p], capture_output=True, text=True)
    check(r.returncode == 0, f"node --check {f}: {r.stderr.strip()}")

# 2. JSON validity
for rel in ["manifest.json", "laws_sources.json", "data/laws_db.json", "data/rnfc_takwin_catalog.json"]:
    p = os.path.join(ROOT, rel)
    try:
        with open(p, "r", encoding="utf-8") as fp:
            json.load(fp)
        check(True, f"JSON valid: {rel}")
    except Exception as e:
        check(False, f"JSON invalid {rel}: {e}")

# 3. Security checks (no hardcoded default password 123456 in active JS/HTML)
with open(os.path.join(ROOT, "index.html"), "r", encoding="utf-8") as fp:
    html = fp.read()
check(not re.search(r"(?:pass|password|pin)\s*[:=]\s*['\"]123456['\"]", html, re.I), "No hardcoded default password '123456' in index.html")
check(os.path.isfile(os.path.join(ROOT, "firestore.rules")), "firestore.rules exists")
check("POF7A" not in open(os.path.join(ROOT, "data/rnfc_takwin_catalog.json"), encoding="utf-8").read().upper(),
      "No POF7A in data/rnfc_takwin_catalog.json")

# 4. SW asset existence
with open(os.path.join(ROOT, "sw.js"), "r", encoding="utf-8") as fp:
    sw = fp.read()
m = re.search(r"const ASSETS = \[(.*?)\];", sw, re.S)
check(bool(m), "sw.js ASSETS array found")
if m:
    assets = re.findall(r"['\"]([^'\"]+)['\"]", m.group(1))
    for a in assets:
        if a == "./":
            continue
        rel = a.lstrip("./")
        check(os.path.exists(os.path.join(ROOT, rel)), f"sw.js asset exists: {rel}")

print(f"\nSummary: {len(errors)} error(s)")
sys.exit(1 if errors else 0)
