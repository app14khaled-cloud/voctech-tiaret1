"""
OMEGA-0 Epistemic Engine & Evaluation Lab.
Golden Rule: OMEGA never trusts the user OR itself blindly.
It verifies every claim against real evidence and classifies strictly into:
  - معلومة مؤكدة (confirmed)
  - معلومة مرجحة (likely)
  - معلومة غير معروفة (unknown)
  - معلومة تحتاج إلى تحقق (needs_verification)
"""
from __future__ import annotations
import re
from dataclasses import dataclass, asdict
from typing import Any, Dict, List


def _norm_ar(text: str) -> str:
    s = str(text or "").lower()
    s = re.sub(r"[\u064b-\u065f\u0670\u0640]", "", s)
    return s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ة", "ه").replace("ى", "ي").strip()


@dataclass
class EpistemicVerdict:
    status: str  # confirmed | likely | unknown | needs_verification
    label_ar: str
    answer: str
    evidence_count: int
    sources: List[str]
    model_confidence_is_proof: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class EpistemicEngine:
    def __init__(self, facts: List[Dict[str, str]]):
        """Each fact dict: {'text': str, 'source': str, 'verified': 'official'|'secondary'}"""
        self.facts = [{"norm": _norm_ar(f["text"]), **f} for f in facts]

    def verify(self, query: str) -> EpistemicVerdict:
        tokens = [t for t in re.split(r"\s+", _norm_ar(query)) if len(t) >= 2]
        if not tokens:
            return EpistemicVerdict(
                status="unknown",
                label_ar="معلومة غير معروفة",
                answer="السؤال فارغ أو لا يحتوي مصطلحات كافية للبحث عن دليل.",
                evidence_count=0,
                sources=[],
            )
        scored = []
        for f in self.facts:
            hits = sum(1 for t in tokens if t in f["norm"])
            if hits > 0:
                ratio = hits / len(tokens)
                scored.append((ratio, hits, f))
        scored.sort(key=lambda x: (x[0], x[1]), reverse=True)

        if not scored:
            return EpistemicVerdict(
                status="unknown",
                label_ar="معلومة غير معروفة",
                answer="لا أملك دليلاً موثقاً في قاعدة المعرفة الحالية للإجابة عن هذا السؤال.",
                evidence_count=0,
                sources=[],
            )

        best_ratio, _, best = scored[0]
        top_sources = list(dict.fromkeys(x[2]["source"] for x in scored[:3]))

        if best_ratio >= 0.7 and best.get("verified") == "official":
            return EpistemicVerdict(
                status="confirmed",
                label_ar="معلومة مؤكدة",
                answer=best["text"],
                evidence_count=len(scored),
                sources=top_sources,
            )
        if best_ratio >= 0.7 and best.get("verified") != "official":
            return EpistemicVerdict(
                status="needs_verification",
                label_ar="معلومة تحتاج إلى تحقق",
                answer=f"وُجد تطابق من مصدر غير رسمي يتطلب تحققاً إضافياً: {best['text']}",
                evidence_count=len(scored),
                sources=top_sources,
            )
        if best_ratio >= 0.4:
            return EpistemicVerdict(
                status="likely",
                label_ar="معلومة مرجحة",
                answer=f"أقرب دليل متاح (تطابق جزئي): {best['text']}",
                evidence_count=len(scored),
                sources=top_sources,
            )
        return EpistemicVerdict(
            status="unknown",
            label_ar="معلومة غير معروفة",
            answer="التطابق ضعيف ولا يكفي لإصدار حكم موثق؛ أرفض التخمين.",
            evidence_count=len(scored),
            sources=top_sources,
        )


def accept_reject_gate(prev_val_loss: float, new_val_loss: float, prev_epistemic_acc: float, new_epistemic_acc: float) -> Dict[str, Any]:
    """Structured Learning Lab gate: accept update ONLY if BOTH validation loss improves AND epistemic accuracy holds."""
    loss_ok = new_val_loss < prev_val_loss
    epi_ok = new_epistemic_acc >= prev_epistemic_acc
    accepted = loss_ok and epi_ok
    return {
        "decision": "ACCEPT" if accepted else "REJECT",
        "loss_improved": loss_ok,
        "prev_val_loss": round(prev_val_loss, 4),
        "new_val_loss": round(new_val_loss, 4),
        "epistemic_ok": epi_ok,
        "prev_epistemic_acc": round(prev_epistemic_acc, 3),
        "new_epistemic_acc": round(new_epistemic_acc, 3),
    }
