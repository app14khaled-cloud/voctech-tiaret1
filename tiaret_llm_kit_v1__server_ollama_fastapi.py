"""
Tiaret OS - Real LLM Inference Server (FastAPI + Arabic RAG + Ollama)
Exposes OpenAI-compatible POST /v1/chat/completions so Tiaret OS can connect directly.
"""
import json
import os
import re
from pathlib import Path
from typing import List, Dict, Any

import requests
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

APP_DIR = Path(__file__).resolve().parent
DATA_DIR = APP_DIR / "data"
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434/api/chat")
DEFAULT_MODEL = os.environ.get("TIARET_MODEL", "tiaret-omega")

app = FastAPI(title="Tiaret OS Real LLM Server", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def norm_ar(text: str) -> str:
    text = str(text or "").lower()
    text = re.sub(r"[\u064b-\u065f\u0670]", "", text)
    text = text.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ة", "ه").replace("ى", "ي")
    return text


def load_rag_chunks() -> List[Dict[str, str]]:
    chunks: List[Dict[str, str]] = []
    rnfc_file = DATA_DIR / "rnfc_takwin_catalog.json"
    if rnfc_file.exists():
        data = json.loads(rnfc_file.read_text(encoding="utf-8"))
        for o in data.get("tiaretOffers", []):
            if o.get("ic") == "POF7A":
                continue
            txt = f"عرض تكويني: {o.get('sa','')} ({o.get('sc','')}) | المؤسسة: {o.get('in','')} | النمط: {o.get('m','')} | الشهادة: {o.get('c','')} | المستوى: {o.get('l','')}"
            chunks.append({"type": "offer", "text": txt, "norm": norm_ar(txt)})
        for b in data.get("branches", []):
            txt = f"شعبة RNFC: {b.get('ar','')} ({b.get('code','')}) | وطنيا: {b.get('n',0)} | تيارت: {b.get('t',0)}"
            chunks.append({"type": "branch", "text": txt, "norm": norm_ar(txt)})

    lib_file = DATA_DIR / "laws-library.json"
    if lib_file.exists():
        lib = json.loads(lib_file.read_text(encoding="utf-8"))
        for lw in lib.get("laws", []):
            txt = f"مرسوم/قانون {lw.get('ref','')}: {lw.get('title','')} | {lw.get('summary','')} | {lw.get('url','')}"
            chunks.append({"type": "law", "text": txt, "norm": norm_ar(txt)})
    return chunks


RAG_CHUNKS = load_rag_chunks()


def retrieve_context(query: str, top_k: int = 6) -> str:
    tokens = [t for t in re.split(r"\s+", norm_ar(query)) if len(t) >= 2]
    if not tokens:
        return ""
    scored = []
    for ch in RAG_CHUNKS:
        score = sum(1 for t in tokens if t in ch["norm"])
        if score > 0:
            scored.append((score, ch["text"]))
    scored.sort(key=lambda x: x[0], reverse=True)
    return "\n".join(f"- {t}" for _, t in scored[:top_k])


class Message(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    model: str = DEFAULT_MODEL
    messages: List[Message]
    temperature: float = 0.2


@app.get("/health")
def health() -> Dict[str, Any]:
    return {"status": "ok", "model": DEFAULT_MODEL, "rag_chunks": len(RAG_CHUNKS)}


@app.post("/v1/chat/completions")
def chat_completions(req: ChatRequest) -> Dict[str, Any]:
    if not req.messages:
        raise HTTPException(status_code=400, detail="messages cannot be empty")
    user_query = req.messages[-1].content
    context = retrieve_context(user_query, top_k=6)

    sys_prompt = (
        "أنت مساعد ذكي متخصص في قطاع التكوين المهني لولاية تيارت (دورة فيفري 2027). "
        "أجب بالعربية الفصحى بدقة ووضوح، واعتمد على السياق الموثق التالي عند وجود أرقام أو مراجع قانونية:\n"
        f"{context if context else 'لا توجد مقاطع مطابقة مباشرة في القاعدة المحلية.'}"
    )
    payload_msgs = [{"role": "system", "content": sys_prompt}] + [m.model_dump() for m in req.messages]
    try:
        r = requests.post(
            OLLAMA_URL,
            json={
                "model": req.model or DEFAULT_MODEL,
                "messages": payload_msgs,
                "stream": False,
                "options": {"temperature": req.temperature},
            },
            timeout=120,
        )
        r.raise_for_status()
        data = r.json()
        reply = data.get("message", {}).get("content", "")
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Ollama backend error: {exc}")

    return {
        "object": "chat.completion",
        "model": req.model or DEFAULT_MODEL,
        "choices": [{"index": 0, "message": {"role": "assistant", "content": reply}, "finish_reason": "stop"}],
        "rag_hits": len(context.splitlines()) if context else 0,
    }
