"""File upload validation & external-egress consent policy."""
from typing import Set

ALLOWED_UPLOAD_EXTS: Set[str] = {".pdf", ".xlsx", ".xls", ".csv", ".txt", ".json", ".docx"}
MAX_UPLOAD_BYTES = 15 * 1024 * 1024


def validate_upload(filename: str, size_bytes: int) -> bool:
    fn = str(filename or "").lower()
    ok_ext = any(fn.endswith(ext) for ext in ALLOWED_UPLOAD_EXTS)
    return ok_ext and (0 < size_bytes <= MAX_UPLOAD_BYTES)


def allow_external_egress(is_private: bool, explicit_consent: bool) -> bool:
    return (not is_private) or explicit_consent
