"""
OMEGA CORE V0.2 Central Orchestrator:
Unifies Voice/Text input -> Prompt Injection Guard -> Semantic Vector Retrieval (with citations)
-> Reasoning Engine (Exact Math vs Evidence-Backed Answer) -> Epistemic Gate -> Audit Log.
"""
from typing import Any, Dict, List, Optional
from memory.vector_search import SemanticVectorIndex
from security.prompt_injection import scan_document_text
from security.audit import AuditLog
from intelligence.epistemic import evaluate_epistemic
from tools.calculations.exact_math import compute_teacher_hours


class OmegaOrchestrator:
    def __init__(self, index: SemanticVectorIndex, audit: AuditLog):
        self.index = index
        self.audit = audit

    def handle(
        self,
        query: str,
        actor: str = "user",
        channel: str = "text",
        excel_rows: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        scan = scan_document_text(query)
        if not scan["safe"]:
            self.audit.record(actor, f"{channel}_query", "blocked_prompt_injection", "blocked")
            return {
                "channel": channel,
                "blocked": True,
                "reason": "Prompt injection detected in input",
                "epistemic": evaluate_epistemic(False, False, False, False, True, []),
            }

        if excel_rows is not None:
            calc = compute_teacher_hours(excel_rows)
            epi = evaluate_epistemic(
                has_evidence=calc["rows"] > 0,
                source_trusted=True,
                has_conflict=calc["duplicates"] > 0,
                reproducible=True,
                missing_data=False,
                sources=["excel_pandas_exact"],
            )
            self.audit.record(actor, f"{channel}_excel", f"rows={calc['rows']}", "ok")
            return {"channel": channel, "mode": "exact_computation", "result": calc, "citations": [], "epistemic": epi}

        hits = self.index.search(query, top_k=4, min_score=0.10)
        if not hits:
            epi = evaluate_epistemic(False, False, False, False, True, [])
            self.audit.record(actor, f"{channel}_query", "no_evidence", "abstained")
            return {"channel": channel, "mode": "abstention", "answer": "لا يوجد دليل موثق كافٍ في قاعدة المعرفة الحالية للإجابة عن هذا السؤال.", "citations": [], "epistemic": epi}

        top = hits[0]
        all_sources = list(dict.fromkeys(h.url or h.source for h in hits))
        has_conflict = len({h.reliability for h in hits[:2]}) > 1
        epi = evaluate_epistemic(
            has_evidence=True,
            source_trusted=(top.reliability in ("official", "user_verified")),
            has_conflict=has_conflict,
            reproducible=True,
            missing_data=(top.score < 0.25),
            sources=all_sources,
        )
        self.audit.record(actor, f"{channel}_query", f"top={top.doc_id}:{top.score}", "ok")
        return {
            "channel": channel,
            "mode": "semantic_rag",
            "answer": top.text,
            "citations": [h.to_dict() for h in hits],
            "epistemic": epi,
        }
