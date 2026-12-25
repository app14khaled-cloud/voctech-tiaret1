"""
Daily public-page change detector for RNFC (rnfc.dz) & Takwin (takwin.dz).
Uses Python standard library only (zero external dependencies).
Never overwrites or corrupts existing Tiaret offers data on bot blocks or HTTP errors.
"""
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

DATA_DIR = Path("data")
STATUS_FILE = DATA_DIR / "sync_status.json"
TARGETS = {
    "rnfc_secteurs": "https://rnfc.dz/secteurs",
    "takwin_offers": "https://www.takwin.dz/Offersinscription",
}


def fetch_page_digest(url: str) -> dict:
    req = Request(url, headers={"User-Agent": "TiaretOS-PublicCheck/1.0 (+https://github.com/app14khaled-cloud/voctech-tiaret1)"})
    try:
        with urlopen(req, timeout=20) as resp:
            raw = resp.read()
            text = raw.decode("utf-8", errors="ignore")
            # Strip whitespace/scripts lightly so minor dynamic tokens don't spam diffs
            cleaned = re.sub(r"\s+", " ", text).strip()
            digest = hashlib.sha256(cleaned.encode("utf-8")).hexdigest()[:16]
            return {"ok": True, "http_status": resp.status, "bytes": len(raw), "sha256_16": digest}
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:200], "sha256_16": ""}


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    prev = {}
    if STATUS_FILE.exists():
        try:
            prev = json.loads(STATUS_FILE.read_text(encoding="utf-8"))
        except Exception:
            prev = {}

    results = {}
    any_changed = False
    for key, url in TARGETS.items():
        info = fetch_page_digest(url)
        old_hash = prev.get("targets", {}).get(key, {}).get("sha256_16", "")
        changed = bool(info.get("ok") and old_hash and info.get("sha256_16") != old_hash)
        if changed:
            any_changed = True
        results[key] = {"url": url, "changed_since_last": changed, **info}

    payload = {
        "last_checked_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "any_change_detected": any_changed,
        "note": "يفحص هذا الملف الصفحات العلنية يومياً فقط ولا يستبدل بيانات العروض المحلية تلقائياً عند وجود حجب أو خطأ.",
        "targets": results,
    }
    STATUS_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(payload, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
