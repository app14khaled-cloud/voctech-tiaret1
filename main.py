"""
OMEGA CORE V0.1 Backend API (FastAPI).
Implements all 10 guarded endpoints with RBAC, input checks, Prompt Injection scanning,
and immutable SHA-256 Audit logging.
"""
from typing import Any, Dict, List, Optional
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

from security.permissions import can_access
from security.audit import AuditLog
from security.prompt_injection import scan_document_text
from security.encryption import validate_upload
from memory.long_memory import MemoryStore
from intelligence.reasoning import run_reasoning_task

app = FastAPI(title="OMEGA CORE V0.1", version="0.1.0")
audit = AuditLog()
memories = MemoryStore()
models_registry = [{"id": "omega-core-v0.1", "params_target": "10M-30M", "status": "architecture_ready"}]
training_runs: List[Dict[str, Any]] = []


def require_perm(role: str, perm: str, actor: str):
    if not can_access(role, perm):
        audit.record(actor, perm, "denied", "forbidden")
        raise HTTPException(status_code=403, detail=f"Forbidden: role={role} lacks {perm}")


class ChatReq(BaseModel):
    prompt: str


class DocReq(BaseModel):
    filename: str
    content: str


class ExcelReq(BaseModel):
    rows: List[Dict[str, Any]]


class MemoryCreate(BaseModel):
    content: str
    source: str
    reliability: str = "user_verified"


class MemoryPatch(BaseModel):
    content: str


@app.post("/api/v1/chat")
def chat(req: ChatReq, x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "chat", x_user)
    out = run_reasoning_task(req.prompt)
    audit.record(x_user, "chat", req.prompt[:60], "ok")
    return out


@app.post("/api/v1/documents")
def upload_document(req: DocReq, x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "doc_upload", x_user)
    if not validate_upload(req.filename, len(req.content.encode("utf-8"))):
        raise HTTPException(status_code=400, detail="Unsupported file type or size")
    scan = scan_document_text(req.content)
    if not scan["safe"]:
        audit.record(x_user, "doc_upload", req.filename, "blocked_prompt_injection")
        raise HTTPException(status_code=422, detail="Prompt injection detected inside document")
    rec = memories.add(req.content[:2000], req.filename, "user_verified", x_user)
    audit.record(x_user, "doc_upload", req.filename, "ok")
    return {"status": "indexed", "memory_id": rec["id"], "scan": scan}


@app.post("/api/v1/analyze/excel")
def analyze_excel(req: ExcelReq, x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "analyze_excel", x_user)
    out = run_reasoning_task("analyze_excel", excel_rows=req.rows)
    audit.record(x_user, "analyze_excel", f"rows={len(req.rows)}", "ok")
    return out


@app.get("/api/v1/memory")
def list_memory(x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "memory_read", x_user)
    return {"items": memories.list_for_user(x_user, is_admin=(x_role == "super_admin"))}


@app.patch("/api/v1/memory/{mid}")
def patch_memory(mid: str, req: MemoryPatch, x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "memory_write", x_user)
    try:
        updated = memories.update(mid, req.content, x_user, is_admin=(x_role == "super_admin"))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Memory not found")
    audit.record(x_user, "memory_patch", mid, "ok")
    return updated


@app.delete("/api/v1/memory/{mid}")
def delete_memory(mid: str, x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "memory_delete", x_user)
    try:
        ok = memories.delete(mid, x_user, is_admin=(x_role == "super_admin"))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    if not ok:
        raise HTTPException(status_code=404, detail="Memory not found")
    audit.record(x_user, "memory_delete", mid, "ok")
    return {"deleted": True, "id": mid}


@app.get("/api/v1/models")
def list_models(x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "model_read", x_user)
    return {"models": models_registry}


@app.post("/api/v1/training/runs")
def start_training(x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "train", x_user)
    run = {"run_id": len(training_runs) + 1, "status": "queued", "by": x_user}
    training_runs.append(run)
    audit.record(x_user, "training_run", str(run["run_id"]), "queued")
    return run


@app.get("/api/v1/evaluations")
def get_evaluations(x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "eval_read", x_user)
    return {"runs": training_runs}


@app.get("/api/v1/audit")
def get_audit(x_role: str = Header("viewer"), x_user: str = Header("guest")):
    require_perm(x_role, "audit_read", x_user)
    return {"valid_chain": audit.verify_chain(), "entries": audit.list_entries()}
