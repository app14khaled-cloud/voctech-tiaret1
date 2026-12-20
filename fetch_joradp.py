#!/usr/bin/env python3
import json
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCES_FILE = ROOT / "laws_sources.json"

def main():
    if not SOURCES_FILE.exists():
        print("laws_sources.json missing")
        return
    sources = json.loads(SOURCES_FILE.read_text(encoding="utf-8"))
    print(f"Loaded {len(sources)} JORADP law sources for VocTech v81.")
    for src in sources:
        url = src.get("url")
        if not url:
            continue
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "VocTech-Tiaret-v81"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                print(f"OK {src.get('id')}: HTTP {resp.status}")
        except Exception as exc:
            print(f"SKIP {src.get('id')}: {exc}")

if __name__ == "__main__":
    main()
