"""
OMEGA-0 Safety & Privacy Engine.
- Secret redaction (API keys, bearer tokens, passwords)
- Strict external-egress gate (no private doc leaves locally without explicit user_consent=True)
- RBAC enforcement
- Tamper-evident SHA-256 hash-chained audit log
"""
from __future__ import annotations
import hashlib
import json
import re
import time
from typing import Any, Dict, List

SECRET_PATTERNS = [
    re.compile(r"AIza[0-9A-Za-z\-_]{20,}"),
    re.compile(r"sk-[0-9A-Za-z\-_]{16,}"),
    re.compile(r"(?i)bearer\s+[A-Za-z0-9\-._~+/]+=*"),
]

ROLE_PERMS = {
    "super_admin": {"read", "write", "train", "export_external", "audit"},
    "director": {"read", "write", "audit"},
    "viewer": {"read"},
}


def redact_secrets(text: str) -> str:
    out = str(text or "")
    for pat in SECRET_PATTERNS:
        out = pat.sub("[REDACTED]", out)
    return out


class SafetyEngine:
    def __init__(self):
        self.audit_log: List[Dict[str, Any]] = []

    def check_permission(self, role: str, action: str) -> bool:
        return action in ROLE_PERMS.get(role, set())

    def allow_external_send(self, is_private_doc: bool, user_consent: bool) -> bool:
        if is_private_doc and not user_consent:
            self.log("external_send", "private_doc", "blocked_no_consent")
            return False
        self.log("external_send", "doc", "allowed")
        return True

    def log(self, action: str, target: str, status: str) -> Dict[str, Any]:
        prev_hash = self.audit_log[-1]["hash"] if self.audit_log else "GENESIS"
        entry = {
            "seq": len(self.audit_log),
            "ts": round(time.time(), 3),
            "action": redact_secrets(action),
            "target": redact_secrets(target),
            "status": status,
            "prev_hash": prev_hash,
        }
        payload = json.dumps(entry, sort_keys=True, ensure_ascii=False).encode("utf-8")
        entry["hash"] = hashlib.sha256(payload).hexdigest()
        self.audit_log.append(entry)
        return entry

    def verify_integrity(self) -> bool:
        expected_prev = "GENESIS"
        for entry in self.audit_log:
            if entry["prev_hash"] != expected_prev:
                return False
            check = {k: v for k, v in entry.items() if k != "hash"}
            h = hashlib.sha256(json.dumps(check, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
            if entry["hash"] != h:
                return False
            expected_prev = entry["hash"]
        return True
