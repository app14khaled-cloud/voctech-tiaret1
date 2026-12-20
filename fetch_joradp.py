#!/usr/bin/env python3
import datetime
import json
import urllib.request

URL = "https://www.joradp.dz/"

def main():
    req = urllib.request.Request(URL, headers={"User-Agent": "VOCTECH-V90-FERRARI/1.0"})
    status = None
    error = None
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            status = resp.status
    except Exception as exc:
        error = str(exc)
    out = {
        "checked_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "source": URL,
        "status": status,
        "error": error,
    }
    print(json.dumps(out, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
