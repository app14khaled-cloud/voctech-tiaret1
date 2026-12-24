"""Tamper-evident SHA-256 hash-chained Audit Log."""
import hashlib, json, re, time
from typing import Any, Dict, List

SECRET_RE = re.compile(r"(AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z\-_]{16,}|bearer\s+[A-Za-z0-9\-._~+/]+=*)", re.IGNORECASE)


def redact(text: str) -> str:
    return SECRET_RE.sub("[REDACTED]", str(text or ""))


class AuditLog:
    def __init__(self):
        self._entries: List[Dict[str, Any]] = []

    def record(self, actor: str, action: str, target: str, status: str) -> Dict[str, Any]:
        prev = self._entries[-1]["hash"] if self._entries else "GENESIS"
        entry = {
            "seq": len(self._entries),
            "ts": round(time.time(), 3),
            "actor": redact(actor),
            "action": redact(action),
            "target": redact(target),
            "status": status,
            "prev_hash": prev,
        }
        entry["hash"] = hashlib.sha256(json.dumps(entry, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
        self._entries.append(entry)
        return entry

    def list_entries(self) -> List[Dict[str, Any]]:
        return list(self._entries)

    def verify_chain(self) -> bool:
        prev = "GENESIS"
        for e in self._entries:
            if e["prev_hash"] != prev:
                return False
            raw = {k: v for k, v in e.items() if k != "hash"}
            if hashlib.sha256(json.dumps(raw, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest() != e["hash"]:
                return False
            prev = e["hash"]
        return True
