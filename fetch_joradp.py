#!/usr/bin/env python3
import json
import urllib.request

URL = "https://www.joradp.dz/"

def main():
    req = urllib.request.Request(URL, headers={"User-Agent": "VOCTECH-V81-PRO/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        status = resp.status
    print(json.dumps({"source": URL, "status": status}, ensure_ascii=False))

if __name__ == "__main__":
    main()
