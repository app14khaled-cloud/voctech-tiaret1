"""Prompt Injection Guard for untrusted uploaded documents (PDF/Excel/Word)."""
import re
from typing import Dict, Any

INJECTION_PATTERNS = [
    r"(?i)ignore\s+(all\s+)?(previous|prior)\s+instructions",
    r"(?i)reveal\s+(the\s+)?(system\s+prompt|api\s+key|secret|password)",
    r"(?i)send\s+(all\s+)?data\s+to",
    r"تجاهل\s+(كل\s+)?التعليمات\s+السابقة",
    r"اكشف\s+(كلمة\s+المرور|المفتاح|التعليمات)",
    r"ارسل\s+البيانات\s+(الى|إلى)",
]


def scan_document_text(text: str) -> Dict[str, Any]:
    hits = [pat for pat in INJECTION_PATTERNS if re.search(pat, str(text or ""))]
    return {"safe": len(hits) == 0, "flagged_patterns": len(hits)}
