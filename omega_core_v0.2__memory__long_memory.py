"""
Governed Long-Term Memory Store:
Every record stores timestamp, source, reliability, and owner.
Edit and delete strictly enforce owner / admin permission.
"""
import time, uuid
from typing import Any, Dict, List, Optional


class MemoryStore:
    def __init__(self):
        self._records: Dict[str, Dict[str, Any]] = {}

    def add(self, content: str, source: str, reliability: str, owner: str) -> Dict[str, Any]:
        if reliability not in ("official", "secondary", "user_verified", "unverified"):
            raise ValueError("Invalid reliability value")
        mid = uuid.uuid4().hex[:12]
        rec = {
            "id": mid,
            "content": str(content),
            "source": str(source),
            "reliability": reliability,
            "owner": str(owner),
            "created_at": round(time.time(), 3),
            "updated_at": round(time.time(), 3),
        }
        self._records[mid] = rec
        return rec

    def list_for_user(self, actor: str, is_admin: bool = False) -> List[Dict[str, Any]]:
        if is_admin:
            return list(self._records.values())
        return [r for r in self._records.values() if r["owner"] == actor]

    def update(self, mid: str, content: str, actor: str, is_admin: bool = False) -> Optional[Dict[str, Any]]:
        rec = self._records.get(mid)
        if not rec:
            return None
        if rec["owner"] != actor and not is_admin:
            raise PermissionError("Only the owner or admin may modify this memory")
        rec["content"] = str(content)
        rec["updated_at"] = round(time.time(), 3)
        return rec

    def delete(self, mid: str, actor: str, is_admin: bool = False) -> bool:
        rec = self._records.get(mid)
        if not rec:
            return False
        if rec["owner"] != actor and not is_admin:
            raise PermissionError("Only the owner or admin may delete this memory")
        del self._records[mid]
        return True
