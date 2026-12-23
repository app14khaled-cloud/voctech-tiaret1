"""Least-privilege RBAC: no engine or role has blind global access."""
from typing import Dict, Set

ROLE_PERMISSIONS: Dict[str, Set[str]] = {
    "super_admin": {"chat", "doc_upload", "analyze_excel", "memory_read", "memory_write", "memory_delete", "model_read", "train", "eval_read", "audit_read"},
    "director": {"chat", "doc_upload", "analyze_excel", "memory_read", "memory_write", "model_read", "eval_read", "audit_read"},
    "viewer": {"chat", "memory_read", "model_read", "eval_read"},
}


def can_access(role: str, permission: str) -> bool:
    return permission in ROLE_PERMISSIONS.get(role, set())
