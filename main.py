"""OMEGA AI LAB — FastAPI Core Server (V2.0).

Upgrades in V2.0:
- Optional Bearer token auth via OMEGA_API_TOKEN env var (no hardcoded secrets)
- Multi-AI ModelRouter including Gemini REST adapter + Ollama + OpenAI-compat + Mock
- Static Code & Security Auditor endpoint (POST /audit/check)
- Google OR-Tools CP-SAT Fair Timetable Solver + Appeals + Research Log
"""

from __future__ import annotations

import csv
import hmac
import io
import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from code_auditor import audit_code
from exporters import build_excel_bytes, build_pdf_bytes
from model_router import build_default_router
from scheduler_cpsat import solve_fair_timetable, validate_schedule_data

app = FastAPI(title="OMEGA AI LAB", version="2.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:8000",
        "http://localhost:8000",
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "https://app14khaled-cloud.github.io",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)

DB = Path("omega.db")
RESEARCH_LOG = Path("research_sources_log.json")
router = build_default_router()


def verify_token(authorization: Optional[str] = Header(default=None)) -> None:
    """Enforce Bearer token when OMEGA_API_TOKEN is set in environment."""
    expected = os.getenv("OMEGA_API_TOKEN", "").strip()
    if not expected:
        return  # Local development mode (no token configured)
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="مطلوب رمز Authorization: Bearer <token>")
    provided = authorization[7:].strip()
    if not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=403, detail="رمز الدخول غير صالح")


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def initialize() -> None:
    with connect() as db:
        db.execute("""
        CREATE TABLE IF NOT EXISTS projects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )
        """)
        db.execute("""
        CREATE TABLE IF NOT EXISTS memory (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        )
        """)
        db.execute("""
        CREATE TABLE IF NOT EXISTS schedule_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            solver TEXT NOT NULL,
            status TEXT NOT NULL,
            equity_score INTEGER NOT NULL,
            payload_json TEXT NOT NULL,
            result_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """)
        db.execute("""
        CREATE TABLE IF NOT EXISTS appeals (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id INTEGER,
            teacher_name TEXT NOT NULL,
            reason TEXT NOT NULL,
            suggested_change TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'قيد الدراسة',
            created_at TEXT NOT NULL,
            FOREIGN KEY (run_id) REFERENCES schedule_runs(id) ON DELETE SET NULL
        )
        """)


initialize()


class ProjectIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)


class MemoryIn(BaseModel):
    project_id: int = Field(..., ge=1)
    content: str = Field(..., min_length=1, max_length=5000)


class AskIn(BaseModel):
    model: str = Field(..., min_length=1)
    prompt: str = Field(..., min_length=1, max_length=8000)
    system: str = Field(default="", max_length=2000)


class AuditIn(BaseModel):
    code: str = Field(..., min_length=1, max_length=50000)
    language: str = Field(default="auto", max_length=20)


class AppealIn(BaseModel):
    run_id: Optional[int] = None
    teacher_name: str = Field(..., min_length=1, max_length=120)
    reason: str = Field(..., min_length=3, max_length=2000)
    suggested_change: str = Field(default="", max_length=1000)


class SchedulePayload(BaseModel):
    teachers: List[Dict[str, Any]]
    rooms: List[Dict[str, Any]]
    courses: List[Dict[str, Any]]
    time_limit_sec: float = Field(default=5.0, ge=0.5, le=30.0)


@app.get("/")
def home() -> Dict[str, Any]:
    auth_mode = "bearer-token" if os.getenv("OMEGA_API_TOKEN", "").strip() else "local-dev-no-auth"
    return {
        "name": "OMEGA AI LAB",
        "version": "2.2",
        "status": "running",
        "auth_mode": auth_mode,
        "providers": router.list_providers(),
    }


@app.post("/projects", dependencies=[Depends(verify_token)])
def create_project(project: ProjectIn) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with connect() as db:
        cur = db.execute(
            "INSERT INTO projects (name, description, created_at) VALUES (?, ?, ?)",
            (project.name.strip(), project.description.strip(), now),
        )
        return {"id": cur.lastrowid, "status": "created"}


@app.get("/projects")
def list_projects() -> List[Dict[str, Any]]:
    with connect() as db:
        rows = db.execute(
            "SELECT id, name, description, created_at FROM projects ORDER BY id DESC"
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/memory", dependencies=[Depends(verify_token)])
def save_memory(item: MemoryIn) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with connect() as db:
        exists = db.execute("SELECT id FROM projects WHERE id = ?", (item.project_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="المشروع غير موجود")
        cur = db.execute(
            "INSERT INTO memory (project_id, content, created_at) VALUES (?, ?, ?)",
            (item.project_id, item.content.strip(), now),
        )
        return {"id": cur.lastrowid, "status": "saved"}


@app.get("/memory/{project_id}")
def read_memory(project_id: int) -> List[Dict[str, Any]]:
    with connect() as db:
        rows = db.execute(
            "SELECT id, content, created_at FROM memory WHERE project_id = ? ORDER BY id DESC",
            (project_id,),
        ).fetchall()
    return [dict(r) for r in rows]


@app.get("/models")
def list_models() -> List[Dict[str, str]]:
    return router.list_providers()


@app.post("/ask", dependencies=[Depends(verify_token)])
async def ask_model(req: AskIn) -> Dict[str, Any]:
    try:
        answer = await router.ask(req.model, req.prompt, system=req.system)
        return {"model": req.model, "answer": answer}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/audit/check", dependencies=[Depends(verify_token)])
def audit_check(req: AuditIn) -> Dict[str, Any]:
    return audit_code(req.code, language=req.language)


@app.post("/schedule/validate", dependencies=[Depends(verify_token)])
def schedule_validate(payload: SchedulePayload) -> Dict[str, Any]:
    return validate_schedule_data(payload.model_dump())


@app.post("/schedule/solve", dependencies=[Depends(verify_token)])
def schedule_solve(payload: SchedulePayload) -> Dict[str, Any]:
    data = payload.model_dump()
    result = solve_fair_timetable(data, time_limit_sec=payload.time_limit_sec)
    if result["ok"] and result["report"]:
        now = datetime.now(timezone.utc).isoformat()
        with connect() as db:
            cur = db.execute(
                """INSERT INTO schedule_runs
                (solver, status, equity_score, payload_json, result_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?)""",
                (
                    result["report"]["solver"],
                    result["report"]["status"],
                    int(result["report"]["equity_score"]),
                    json.dumps(data, ensure_ascii=False),
                    json.dumps(result, ensure_ascii=False),
                    now,
                ),
            )
            result["run_id"] = cur.lastrowid
    return result


@app.get("/schedule/runs")
def list_schedule_runs() -> List[Dict[str, Any]]:
    with connect() as db:
        rows = db.execute(
            "SELECT id, solver, status, equity_score, created_at FROM schedule_runs ORDER BY id DESC LIMIT 20"
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/schedule/export/csv", dependencies=[Depends(verify_token)])
def export_schedule_csv(payload: SchedulePayload) -> StreamingResponse:
    result = solve_fair_timetable(payload.model_dump(), time_limit_sec=payload.time_limit_sec)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow(["اليوم", "الفترة", "صباحي/مسائي", "الفوج", "المادة", "النوع", "الأستاذ", "القاعة", "المؤسسة"])
    for a in result["assignments"]:
        writer.writerow([
            a["day_ar"], a["slot_ar"], a["period_ar"], a["group"],
            a["subject"], a["work_type_ar"], a["teacher_name"], a["room_name"], a["institution"]
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=omega_fair_schedule.csv"},
    )



@app.post("/schedule/export/xlsx", dependencies=[Depends(verify_token)])
def export_schedule_xlsx(payload: SchedulePayload) -> StreamingResponse:
    result = solve_fair_timetable(payload.model_dump(), time_limit_sec=payload.time_limit_sec)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    xlsx_bytes = build_excel_bytes(result)
    return StreamingResponse(
        iter([xlsx_bytes]),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=omega_fair_schedule.xlsx"},
    )


@app.post("/schedule/export/pdf", dependencies=[Depends(verify_token)])
def export_schedule_pdf(payload: SchedulePayload) -> StreamingResponse:
    result = solve_fair_timetable(payload.model_dump(), time_limit_sec=payload.time_limit_sec)
    if not result["ok"]:
        raise HTTPException(status_code=400, detail=result["message"])
    pdf_bytes = build_pdf_bytes(result)
    return StreamingResponse(
        iter([pdf_bytes]),
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=omega_fair_schedule.pdf"},
    )

@app.post("/appeals", dependencies=[Depends(verify_token)])
def create_appeal(item: AppealIn) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with connect() as db:
        cur = db.execute(
            """INSERT INTO appeals (run_id, teacher_name, reason, suggested_change, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?)""",
            (
                item.run_id,
                item.teacher_name.strip(),
                item.reason.strip(),
                item.suggested_change.strip(),
                "قيد الدراسة",
                now,
            ),
        )
        return {"id": cur.lastrowid, "status": "created"}


@app.get("/appeals")
def list_appeals() -> List[Dict[str, Any]]:
    with connect() as db:
        rows = db.execute(
            "SELECT id, run_id, teacher_name, reason, suggested_change, status, created_at FROM appeals ORDER BY id DESC"
        ).fetchall()
    return [dict(r) for r in rows]


@app.get("/research")
def get_research_log() -> Dict[str, Any]:
    if not RESEARCH_LOG.exists():
        return {"entries": []}
    return json.loads(RESEARCH_LOG.read_text(encoding="utf-8"))
