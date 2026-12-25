"""OMEGA AI LAB V2.0 — Static Code & Security Auditor (Python / JS / HTML).

Runs lightweight offline checks against submitted source code:
- Python syntax validation (ast.parse)
- Common XSS / injection / secret-leak anti-patterns
- Actionable Arabic findings with severity levels (high / medium / low)
"""

from __future__ import annotations

import ast
import re
from typing import Any, Dict, List

PATTERNS = [
    (
        "high",
        "HARDCODED_SECRET",
        re.compile(r"(?i)(api[_-]?key|secret|password|token)\s*[:=]\s*['\"][A-Za-z0-9_\-]{12,}['\"]"),
        "احتمال وجود مفتاح سري أو كلمة مرور مكتوبة مباشرة داخل الكود — انقلها إلى متغيرات البيئة.",
    ),
    (
        "high",
        "DANGEROUS_EVAL",
        re.compile(r"\b(eval|exec)\s*\("),
        "استخدام eval/exec خطير وقد يتيح تنفيذ كود ضار.",
    ),
    (
        "medium",
        "INNER_HTML_SINK",
        re.compile(r"\.innerHTML\s*="),
        "استخدام innerHTML مباشر — تأكد من ترميز المدخلات عبر esc(...) لمنع ثغرة XSS.",
    ),
    (
        "medium",
        "SQL_STRING_CONCAT",
        re.compile(r"(?i)(SELECT|INSERT|UPDATE|DELETE).{0,60}(\+|\.format\(|f['\"])"),
        "احتمال دمج نصوص في استعلام SQL — استخدم استعلامات مقيّدة بالمعاملات (?) فقط.",
    ),
    (
        "low",
        "ALERT_USAGE",
        re.compile(r"\balert\s*\("),
        "استخدام alert() يعطّل تجربة المستخدم — استخدم إشعارات Toast بدلاً منه.",
    ),
]


def audit_code(code: str, language: str = "auto") -> Dict[str, Any]:
    findings: List[Dict[str, str]] = []
    lang = language.lower().strip()

    if lang in ("python", "py"):
        try:
            ast.parse(code)
        except SyntaxError as exc:
            findings.append({
                "severity": "high",
                "code": "PY_SYNTAX_ERROR",
                "line": str(exc.lineno or "?"),
                "msg": f"خطأ في بنية Python: {exc.msg}",
            })

    for lineno, line in enumerate(code.splitlines(), 1):
        for sev, code_id, regex, msg in PATTERNS:
            if regex.search(line):
                findings.append({
                    "severity": sev,
                    "code": code_id,
                    "line": str(lineno),
                    "msg": msg,
                })

    high = sum(1 for f in findings if f["severity"] == "high")
    med = sum(1 for f in findings if f["severity"] == "medium")
    low = sum(1 for f in findings if f["severity"] == "low")
    score = max(0, 100 - high * 25 - med * 10 - low * 3)

    return {
        "ok": high == 0,
        "language": lang,
        "score": score,
        "summary": {"high": high, "medium": med, "low": low, "total": len(findings)},
        "findings": findings,
    }
