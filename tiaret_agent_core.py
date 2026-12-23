#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Tiaret Agent Core (Mini-Agent Orchestrator)
-------------------------------------------
A clean, self-contained, zero-dependency Python agent framework implementing:
  1) Arabic-aware RAG Retriever (normalization + token scoring)
  2) Intent Router & Multi-step Planner
  3) Role-Based Tool Registry & Dispatcher (RBAC + instCode isolation)
  4) Sliding Short-Term Memory
  5) Critic & Secret-Redaction Safety Gate
  6) SHA-256 Hash-Chained Audit Log
  7) Optional Pluggable LLM Adapter Hook (env-var only, zero hardcoded secrets)
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple


# ── Arabic Normalization ────────────────────────────────────────────────────
_DIACRITICS_RE = re.compile(r"[\u064B-\u065F\u0670\u0640]")


def normalize_ar(text: str) -> str:
    s = str(text or "").lower()
    s = _DIACRITICS_RE.sub("", s)
    s = s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")
    s = s.replace("ة", "ه").replace("ى", "ي")
    s = re.sub(r"[^\w\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _stem_ar(tok: str) -> str:
    for pfx in ("وال", "بال", "كال", "فال", "لل", "ال"):
        if tok.startswith(pfx) and len(tok) - len(pfx) >= 3:
            return tok[len(pfx):]
    if tok.startswith("و") and len(tok) >= 4:
        return tok[1:]
    return tok


def tokenize(text: str) -> List[str]:
    out: List[str] = []
    for t in normalize_ar(text).split():
        if len(t) >= 2:
            out.append(_stem_ar(t))
    return out


# ── Secret Redaction & Safety Gate ──────────────────────────────────────────
_SECRET_PATTERNS = [
    re.compile(r"AIza[0-9A-Za-z_-]{20,}"),
    re.compile(r"Bearer\s+[A-Za-z0-9._-]{20,}", re.I),
    re.compile(r"(password|pass|pin|secret|token|api[_-]?key)\s*[:=]\s*[\"']?[^\"'\s,;]+", re.I),
]


def redact_secrets(text: str) -> str:
    out = str(text or "")
    for pat in _SECRET_PATTERNS:
        out = pat.sub("[REDACTED]", out)
    return out


# ── SHA-256 Hash-Chained Audit Log ──────────────────────────────────────────
class AuditLog:
    def __init__(self) -> None:
        self._entries: List[Dict[str, Any]] = []

    def append(self, actor: str, role: str, action: str, details: str = "") -> Dict[str, Any]:
        prev_hash = self._entries[-1]["hash"] if self._entries else "GENESIS"
        body = {
            "ts": round(time.time(), 3),
            "actor": redact_secrets(actor)[:120],
            "role": role[:32],
            "action": action[:80],
            "details": redact_secrets(details)[:300],
            "prev_hash": prev_hash,
        }
        digest = hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
        entry = dict(body, hash=digest)
        self._entries.append(entry)
        return entry

    def verify(self) -> Tuple[bool, Optional[int]]:
        for idx, item in enumerate(self._entries):
            saved_hash = item.get("hash")
            body = {k: v for k, v in item.items() if k != "hash"}
            expected_prev = "GENESIS" if idx == 0 else self._entries[idx - 1]["hash"]
            if body.get("prev_hash") != expected_prev:
                return False, idx
            calc = hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
            if calc != saved_hash:
                return False, idx
        return True, None

    def all(self) -> List[Dict[str, Any]]:
        return list(self._entries)


# ── Data Models ─────────────────────────────────────────────────────────────
@dataclass
class UserContext:
    user_id: str
    role: str = "viewer"  # admin | manager | inst_editor | viewer
    inst_code: str = ""
    active: bool = True


@dataclass
class Tool:
    name: str
    description: str
    allowed_roles: List[str]
    fn: Callable[..., Any]
    requires_own_inst: bool = False


@dataclass
class PlanStep:
    kind: str  # "retrieve" | "tool" | "llm" | "audit"
    target: str
    params: Dict[str, Any] = field(default_factory=dict)


# ── Arabic-Aware Mini-RAG Retriever (TF-IDF style) ──────────────────────────
class KnowledgeStore:
    def __init__(self, docs: Optional[List[Dict[str, str]]] = None) -> None:
        self.docs: List[Dict[str, str]] = []
        self._tokens: List[List[str]] = []
        if docs:
            for d in docs:
                self.add(d.get("id", ""), d.get("title", ""), d.get("body", ""))

    def add(self, doc_id: str, title: str, body: str) -> None:
        self.docs.append({"id": doc_id, "title": title, "body": body})
        self._tokens.append(tokenize(f"{title} {body}"))

    def search(self, query: str, top_k: int = 3) -> List[Dict[str, Any]]:
        q_tokens = tokenize(query)
        if not q_tokens or not self.docs:
            return []
        n_docs = len(self.docs)
        df: Dict[str, int] = {}
        for qt in set(q_tokens):
            df[qt] = sum(1 for dt in self._tokens if qt in dt)

        scored: List[Tuple[float, Dict[str, str]]] = []
        for doc, dt in zip(self.docs, self._tokens):
            if not dt:
                continue
            score = 0.0
            for qt in q_tokens:
                tf = dt.count(qt)
                if tf > 0:
                    idf = math.log((n_docs + 1) / (df[qt] + 1)) + 1.0
                    score += (1.0 + math.log(tf)) * idf
            if score > 0:
                scored.append((round(score, 4), doc))

        scored.sort(key=lambda x: x[0], reverse=True)
        return [{"score": s, **d} for s, d in scored[:top_k]]


# ── Rate Limiter ────────────────────────────────────────────────────────────
class RateLimiter:
    def __init__(self, max_calls: int = 20, window_sec: float = 60.0) -> None:
        self.max_calls = max_calls
        self.window_sec = window_sec
        self._hits: Dict[str, List[float]] = {}

    def allow(self, key: str) -> bool:
        now = time.time()
        window_start = now - self.window_sec
        hits = [t for t in self._hits.get(key, []) if t >= window_start]
        if len(hits) >= self.max_calls:
            self._hits[key] = hits
            return False
        hits.append(now)
        self._hits[key] = hits
        return True


# ── Main Agent Orchestrator ─────────────────────────────────────────────────
class TiaretAgentCore:
    def __init__(
        self,
        knowledge: Optional[KnowledgeStore] = None,
        max_memory: int = 12,
        llm_adapter: Optional[Callable[[str, List[Dict[str, Any]]], str]] = None,
    ) -> None:
        self.knowledge = knowledge or KnowledgeStore()
        self.tools: Dict[str, Tool] = {}
        self.memory: List[Dict[str, str]] = []
        self.max_memory = max_memory
        self.audit = AuditLog()
        self.limiter = RateLimiter(max_calls=30, window_sec=60.0)
        self.llm_adapter = llm_adapter

    def register_tool(self, tool: Tool) -> None:
        self.tools[tool.name] = tool

    def _remember(self, role: str, content: str) -> None:
        self.memory.append({"role": role, "content": redact_secrets(content)})
        if len(self.memory) > self.max_memory:
            self.memory = self.memory[-self.max_memory:]

    def _can_run(self, user: UserContext, tool: Tool, params: Dict[str, Any]) -> bool:
        if not user.active:
            return False
        if user.role == "admin":
            return True
        if user.role not in tool.allowed_roles:
            return False
        if tool.requires_own_inst:
            return bool(user.inst_code and params.get("inst_code") == user.inst_code)
        return True

    def plan(self, query: str) -> List[PlanStep]:
        q = normalize_ar(query)
        steps: List[PlanStep] = [PlanStep("retrieve", "knowledge", {"query": query})]

        if any(k in q for k in ("عدد", "احصاء", "كم عرض", "عروض")):
            if "offers_stats" in self.tools:
                steps.append(PlanStep("tool", "offers_stats"))
        if any(k in q for k in ("قانون", "مرسوم", "ترقيه", "توظيف", "متواصل")):
            if "suggest_law" in self.tools:
                steps.append(PlanStep("tool", "suggest_law", {"query": query}))
        if any(k in q for k in ("تحديث", "مؤسسه")) and "update_inst" in self.tools:
            m = re.search(r"\b(\d{4})\b", q)
            steps.append(PlanStep("tool", "update_inst", {"inst_code": m.group(1) if m else ""}))
        if self.llm_adapter is not None:
            steps.append(PlanStep("llm", "adapter"))

        steps.append(PlanStep("audit", "critic"))
        return steps

    def execute_tool(self, user: UserContext, name: str, params: Dict[str, Any]) -> Dict[str, Any]:
        tool = self.tools.get(name)
        if not tool:
            self.audit.append(user.user_id, user.role, f"TOOL_MISSING:{name}")
            return {"ok": False, "error": f"الأداة غير موجودة: {name}"}
        if not self._can_run(user, tool, params):
            self.audit.append(user.user_id, user.role, f"DENIED:{name}", str(params))
            return {"ok": False, "error": "ليست لديك صلاحية لتنفيذ هذه الأداة."}
        try:
            res = tool.fn(**params)
            self.audit.append(user.user_id, user.role, f"OK:{name}", "تم التنفيذ")
            return {"ok": True, "result": res}
        except Exception as exc:
            self.audit.append(user.user_id, user.role, f"ERROR:{name}", type(exc).__name__)
            return {"ok": False, "error": "تعذّر تنفيذ الأداة بسبب خطأ في المعطيات."}

    def handle(self, user: UserContext, query: str) -> Dict[str, Any]:
        if not user.active:
            self.audit.append(user.user_id, user.role, "BLOCKED_INACTIVE")
            return {"ok": False, "error": "الحساب موقوف."}
        if not self.limiter.allow(user.user_id):
            self.audit.append(user.user_id, user.role, "RATE_LIMITED")
            return {"ok": False, "error": "تم تجاوز معدل الطلبات المسموح."}

        self._remember("user", query)
        steps = self.plan(query)
        context_hits: List[Dict[str, Any]] = []
        tool_results: List[Dict[str, Any]] = []
        llm_text: Optional[str] = None

        for step in steps:
            if step.kind == "retrieve":
                context_hits = self.knowledge.search(step.params.get("query", query), top_k=3)
            elif step.kind == "tool":
                out = self.execute_tool(user, step.target, step.params)
                tool_results.append({"tool": step.target, **out})
            elif step.kind == "llm" and self.llm_adapter is not None:
                llm_text = redact_secrets(self.llm_adapter(query, context_hits))
            elif step.kind == "audit":
                self.audit.append(user.user_id, user.role, "HANDLE_COMPLETE", f"hits={len(context_hits)} tools={len(tool_results)}")

        payload = {
            "ok": True,
            "query": redact_secrets(query),
            "plan": [f"{s.kind}:{s.target}" for s in steps],
            "context_hits": context_hits,
            "tool_results": tool_results,
            "llm_reply": llm_text,
            "audit_valid": self.audit.verify()[0],
        }
        self._remember("assistant", json.dumps(payload, ensure_ascii=False))
        return payload


# ── Self-Test Suite ─────────────────────────────────────────────────────────
def _run_self_test() -> None:
    store = KnowledgeStore([
        {"id": "jo_2009_013", "title": "المرسوم التنفيذي 09-93", "body": "القانون الأساسي الخاص بأسلاك التكوين والتعليم المهنيين والترقية والتوظيف."},
        {"id": "jo_2016_067", "title": "المرسوم التنفيذي 16-282", "body": "تنظيم التكوين المهني الأولي والشهادات المتوجة له."},
        {"id": "jo_2024_010", "title": "المرسوم التنفيذي 24-74", "body": "تنظيم وتتويج التكوين المهني المتواصل والرسكلة."},
    ])
    agent = TiaretAgentCore(knowledge=store)

    agent.register_tool(Tool(
        name="offers_stats",
        description="Returns current Tiaret dataset summary",
        allowed_roles=["admin", "manager", "viewer", "inst_editor"],
        fn=lambda: {"offers": 183, "institutions": 30, "specialties": 101},
    ))
    agent.register_tool(Tool(
        name="suggest_law",
        description="Matches decrees by Arabic keyword",
        allowed_roles=["admin", "manager", "viewer", "inst_editor"],
        fn=lambda query: store.search(query, top_k=1),
    ))
    agent.register_tool(Tool(
        name="update_inst",
        description="Updates one institution record (isolated by inst_code)",
        allowed_roles=["admin", "manager", "inst_editor"],
        requires_own_inst=True,
        fn=lambda inst_code: {"updated": inst_code},
    ))

    admin = UserContext(user_id="khaled", role="admin", active=True)
    ed_1404 = UserContext(user_id="dir_1404", role="inst_editor", inst_code="1404", active=True)
    revoked = UserContext(user_id="old_user", role="admin", active=False)

    r1 = agent.handle(admin, "كم عرض تكوين متاح وما هو قانون الترقية؟")
    assert r1["ok"] and r1["tool_results"][0]["result"]["offers"] == 183
    assert r1["context_hits"][0]["id"] == "jo_2009_013"

    r2 = agent.execute_tool(ed_1404, "update_inst", {"inst_code": "1404"})
    r3 = agent.execute_tool(ed_1404, "update_inst", {"inst_code": "1405"})
    assert r2["ok"] is True and r3["ok"] is False

    r4 = agent.handle(revoked, "كم عرض؟")
    assert r4["ok"] is False

    assert redact_secrets("password=SecretValue99") == "[REDACTED]"
    ok_chain, broken = agent.audit.verify()
    assert ok_chain is True and broken is None

    print(json.dumps({
        "self_test": "ALL_PASS",
        "rag_top_hit": r1["context_hits"][0]["id"],
        "offers_tool": r1["tool_results"][0]["result"],
        "own_inst_allowed": r2["ok"],
        "other_inst_blocked": not r3["ok"],
        "revoked_blocked": not r4["ok"],
        "audit_entries": len(agent.audit.all()),
        "audit_chain_valid": ok_chain,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    _run_self_test()
