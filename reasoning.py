"""OMEGA Reasoning Manager: separates exact computation from language prediction."""
from typing import Any, Dict, List
from tools.calculations.exact_math import compute_teacher_hours
from .epistemic import evaluate_epistemic


def run_reasoning_task(query: str, excel_rows: List[Dict[str, Any]] | None = None) -> Dict[str, Any]:
    steps = ["1. فهم المطلوب", "2. تحديد البيانات المتوفرة"]
    if excel_rows is not None:
        steps.extend(["3. اختيار أداة الحساب الدقيقة (Pandas)", "4. تنفيذ الجمع وكشف التكرار"])
        calc = compute_teacher_hours(excel_rows)
        steps.append("5. مراجعة النتائج عبر محرك حدود المعرفة")
        epi = evaluate_epistemic(
            has_evidence=calc["rows"] > 0,
            source_trusted=True,
            has_conflict=calc["duplicates"] > 0,
            reproducible=calc["reproducible"],
            missing_data=False,
            sources=["uploaded_excel_pandas"],
        )
        return {"mode": "exact_computation", "steps": steps, "result": calc, "epistemic": epi}
    steps.extend(["3. فحص الدليل قبل التوقع اللغوي", "4. الامتناع عند غياب الدليل"])
    epi = evaluate_epistemic(has_evidence=False, source_trusted=False, has_conflict=False, reproducible=False, missing_data=True, sources=[])
    return {"mode": "language_abstention", "steps": steps, "result": {"query": query}, "epistemic": epi}
