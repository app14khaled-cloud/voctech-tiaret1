"""Exact deterministic calculations (NEVER guessed by LLM)."""
from typing import Dict, List, Any
import pandas as pd


def compute_teacher_hours(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Expects rows like {'teacher': '...', 'institution': '...', 'required': 18, 'completed': 14}."""
    if not rows:
        return {"rows": 0, "total_required": 0.0, "total_completed": 0.0, "total_deficit": 0.0, "duplicates": 0, "reproducible": True}
    df = pd.DataFrame(rows)
    df["required"] = pd.to_numeric(df["required"], errors="coerce").fillna(0.0)
    df["completed"] = pd.to_numeric(df["completed"], errors="coerce").fillna(0.0)
    df["deficit"] = (df["required"] - df["completed"]).clip(lower=0.0)
    dups = int(df.duplicated(subset=["teacher", "institution"]).sum()) if {"teacher", "institution"}.issubset(df.columns) else 0
    return {
        "rows": int(len(df)),
        "total_required": round(float(df["required"].sum()), 2),
        "total_completed": round(float(df["completed"].sum()), 2),
        "total_deficit": round(float(df["deficit"].sum()), 2),
        "duplicates": dups,
        "reproducible": True,
    }
