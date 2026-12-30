"""
STELLAR V2 Cloud API — FastAPI Backend (V14.3)
Ready for Google Cloud Run, Render, Railway, or Fly.io.
Zero hardcoded secrets: configure via environment variables:
  - PORT (default 8080)
  - STELLAR_DB_PATH (default ./stellar_cloud.db)
  - STELLAR_API_KEY (optional; if set, requires Authorization: Bearer <key>)
  - ALLOWED_ORIGINS (comma-separated CORS origins, default *)
"""
from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import time
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from evolution_lab_stellar_app import (
    build_blueprint,
    evolve,
    infer_constraints,
    real_microbenchmark,
)

DB_PATH = os.environ.get("STELLAR_DB_PATH", "./stellar_cloud.db")
API_KEY = os.environ.get("STELLAR_API_KEY", "").strip()
RAW_ORIGINS = os.environ.get("ALLOWED_ORIGINS", "*").strip()
ALLOWED_ORIGINS = [o.strip() for o in RAW_ORIGINS.split(",") if o.strip()] or ["*"]

app = FastAPI(title="STELLAR V2 Cloud API", version="14.3.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
    allow_credentials=False,
)


@contextmanager
def get_db():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    try:
        yield con
        con.commit()
    finally:
        con.close()


def init_db() -> None:
    with get_db() as con:
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS stellar_runs (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                idea TEXT NOT NULL,
                best_arch_id TEXT NOT NULL,
                best_score INTEGER NOT NULL,
                pareto_json TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                prev_hash TEXT NOT NULL,
                entry_hash TEXT NOT NULL
            )
            """
        )


init_db()


def verify_auth(authorization: Optional[str] = Header(default=None)) -> None:
    if not API_KEY:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token")
    token = authorization.removeprefix("Bearer ").strip()
    if not hashlib.sha256(token.encode()).digest() == hashlib.sha256(API_KEY.encode()).digest():
        raise HTTPException(status_code=403, detail="Invalid token")


class EvaluateRequest(BaseModel):
    idea: str = Field(..., min_length=3, max_length=2000)
    users: str = Field(default="medium", pattern="^(small|medium|large)$")
    offline: str = Field(default="sometimes", pattern="^(no|sometimes|yes)$")
    sensitivity: str = Field(default="high", pattern="^(normal|high|critical)$")
    budget: str = Field(default="balanced", pattern="^(tight|balanced|flexible)$")
    seed: int = Field(default=41, ge=1, le=9999)
    weights: Dict[str, int] = Field(
        default_factory=lambda: {
            "performance": 20,
            "offline": 20,
            "security": 25,
            "cost": 15,
            "maintainability": 20,
        }
    )


def compute_entry_hash(prev_hash: str, run_id: str, created_at: str, payload_json: str) -> str:
    raw = f"{prev_hash}|{run_id}|{created_at}|{payload_json}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "version": "STELLAR V2 Cloud V14.3",
        "auth_required": bool(API_KEY),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/evaluate", dependencies=[Depends(verify_auth)])
def evaluate(req: EvaluateRequest):
    expected_keys = {"performance", "offline", "security", "cost", "maintainability"}
    if set(req.weights.keys()) != expected_keys or sum(req.weights.values()) != 100:
        raise HTTPException(status_code=400, detail="Weights must contain 5 keys summing to 100.")
    if any(v < 0 or v > 100 for v in req.weights.values()):
        raise HTTPException(status_code=400, detail="Each weight must be between 0 and 100.")

    started = time.perf_counter()
    c = infer_constraints(req.idea, req.users, req.offline, req.sensitivity, req.budget)
    candidates, trace, frontier = evolve(c, req.weights, seed=req.seed)
    bench = real_microbenchmark()
    blueprints = {x["id"]: build_blueprint(req.idea, x) for x in candidates}
    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)

    run_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    best = candidates[0]
    result = {
        "run_id": run_id,
        "created_at": created_at,
        "version": "STELLAR V2 Cloud V14.3",
        "idea": req.idea,
        "seed": req.seed,
        "constraints": c,
        "weights": req.weights,
        "candidates": candidates,
        "evolution_trace": trace,
        "pareto_frontier": frontier,
        "runtime_benchmark": bench,
        "api_elapsed_ms": elapsed_ms,
        "blueprints": blueprints,
    }
    payload_json = json.dumps(result, ensure_ascii=False)

    with get_db() as con:
        row = con.execute("SELECT entry_hash FROM stellar_runs ORDER BY created_at DESC LIMIT 1").fetchone()
        prev_hash = row["entry_hash"] if row else "GENESIS"
        entry_hash = compute_entry_hash(prev_hash, run_id, created_at, payload_json)
        con.execute(
            """
            INSERT INTO stellar_runs
                (id, created_at, idea, best_arch_id, best_score, pareto_json, payload_json, prev_hash, entry_hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                run_id,
                created_at,
                req.idea,
                best["id"],
                int(best["score"]),
                json.dumps(frontier, ensure_ascii=False),
                payload_json,
                prev_hash,
                entry_hash,
            ),
        )

    result["audit"] = {"prev_hash": prev_hash, "entry_hash": entry_hash}
    return result


@app.get("/api/runs", dependencies=[Depends(verify_auth)])
def list_runs(limit: int = 20):
    limit = max(1, min(limit, 100))
    with get_db() as con:
        rows = con.execute(
            """
            SELECT id, created_at, idea, best_arch_id, best_score, pareto_json, prev_hash, entry_hash
            FROM stellar_runs ORDER BY created_at DESC LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return {
        "runs": [
            {
                "id": r["id"],
                "created_at": r["created_at"],
                "idea": r["idea"],
                "best_arch_id": r["best_arch_id"],
                "best_score": r["best_score"],
                "pareto_frontier": json.loads(r["pareto_json"]),
                "prev_hash": r["prev_hash"],
                "entry_hash": r["entry_hash"],
            }
            for r in rows
        ]
    }


@app.get("/api/runs/{run_id}", dependencies=[Depends(verify_auth)])
def get_run(run_id: str):
    with get_db() as con:
        r = con.execute("SELECT payload_json, prev_hash, entry_hash FROM stellar_runs WHERE id = ?", (run_id,)).fetchone()
    if not r:
        raise HTTPException(status_code=404, detail="Run not found")
    data = json.loads(r["payload_json"])
    data["audit"] = {"prev_hash": r["prev_hash"], "entry_hash": r["entry_hash"]}
    return data
