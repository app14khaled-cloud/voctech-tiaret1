"""
Hugging Face Spaces - Tiaret OS Real Neural LLM API (Transformers + FastAPI)
Upload this folder + dataset files to a new Docker Space on huggingface.co/spaces.
"""
import json, os, re
from pathlib import Path
from typing import List, Dict, Any
import torch
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL_ID = os.environ.get("BASE_MODEL", "Qwen/Qwen2.5-1.5B-Instruct")
DATA_DIR = Path(__file__).resolve().parent / "data"

app = FastAPI(title="Tiaret OS Cloud Neural LLM", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

tokenizer = AutoTokenizer.from_pretrained(MODEL_ID, trust_remote_code=False)
model = AutoModelForCausalLM.from_pretrained(
    MODEL_ID,
    torch_dtype=torch.float16 if torch.cuda.is_available() else torch.float32,
    device_map="auto" if torch.cuda.is_available() else None,
    trust_remote_code=False,
)

def norm_ar(s: str) -> str:
    s = str(s or "").lower()
    s = re.sub(r"[\u064b-\u065f\u0670]", "", s)
    return s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ة", "ه").replace("ى", "ي")

def build_rag() -> List[Dict[str, str]]:
    chunks = []
    f = DATA_DIR / "rnfc_takwin_catalog.json"
    if f.exists():
        d = json.loads(f.read_text(encoding="utf-8"))
        for o in d.get("tiaretOffers", []):
            if o.get("ic") == "POF7A":
                continue
            t = f"عرض: {o.get('sa','')} ({o.get('sc','')}) | {o.get('in','')} | {o.get('m','')} | {o.get('c','')}"
            chunks.append({"t": t, "n": norm_ar(t)})
    return chunks

CHUNKS = build_rag()

def retrieve(q: str, k: int = 6) -> str:
    toks = [x for x in norm_ar(q).split() if len(x) >= 2]
    scored = [(sum(1 for x in toks if x in c["n"]), c["t"]) for c in CHUNKS]
    scored = [x for x in scored if x[0] > 0]
    scored.sort(key=lambda x: x[0], reverse=True)
    return "\n".join(f"- {t}" for _, t in scored[:k])

class Msg(BaseModel):
    role: str
    content: str

class Req(BaseModel):
    model: str = MODEL_ID
    messages: List[Msg]
    temperature: float = 0.25

@app.get("/")
def root() -> Dict[str, Any]:
    return {"status": "ok", "model": MODEL_ID, "rag_chunks": len(CHUNKS)}

@app.post("/v1/chat/completions")
def chat(req: Req) -> Dict[str, Any]:
    q = req.messages[-1].content if req.messages else ""
    ctx = retrieve(q, 6)
    sys_msg = {"role": "system", "content": "أنت مساعد ذكي لقطاع التكوين المهني بولاية تيارت (فيفري 2027). أجب بالفصحى بدقة:\n" + ctx}
    msgs = [sys_msg] + [m.model_dump() for m in req.messages]
    prompt = tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
    inputs = tokenizer(prompt, return_tensors="pt").to(model.device)
    out = model.generate(**inputs, max_new_tokens=320, do_sample=req.temperature > 0, temperature=max(req.temperature, 0.01))
    reply = tokenizer.decode(out[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True)
    return {"choices": [{"index": 0, "message": {"role": "assistant", "content": reply}, "finish_reason": "stop"}]}
