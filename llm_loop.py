#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Parallel ReAct Tool-Calling Loop (Zero external dependencies)
Reads GEMINI_API_KEY strictly from environment variable.
"""
import json
import os
import urllib.request
from typing import Any, Callable, Dict, List


class ParallelAgentLoop:
    def __init__(self, system_policy: str, tools: Dict[str, Callable[..., Any]], max_steps: int = 4):
        self.system_policy = system_policy
        self.tools = tools
        self.max_steps = max_steps
        self.api_key = os.environ.get("GEMINI_API_KEY", "")
        self.endpoint = os.environ.get(
            "LLM_ENDPOINT",
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
        )

    def _call_model(self, messages: List[Dict[str, str]]) -> str:
        if not self.api_key:
            raise RuntimeError("اضبط متغيّر البيئة GEMINI_API_KEY أولاً.")
        prompt = self.system_policy + "\n\n" + "\n".join(
            f"{m['role']}: {m['content']}" for m in messages
        )
        body = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8")
        req = urllib.request.Request(
            self.endpoint,
            data=body,
            headers={"Content-Type": "application/json", "x-goog-api-key": self.api_key},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return data["candidates"][0]["content"]["parts"][0]["text"]

    def _critic_ok(self, text: str) -> bool:
        banned = ("AIza", "BEGIN PRIVATE KEY", "password=")
        return not any(b in text for b in banned)

    def run(self, user_query: str) -> str:
        messages = [{"role": "user", "content": user_query}]
        tool_list = ", ".join(self.tools.keys())
        instructions = (
            f"الأدوات المتاحة: [{tool_list}]. "
            'إذا احتجت أداة، أجب بصيغة JSON فقط: {"tool": "اسم_الأداة", "args": {}} '
            'وإلا أجب بصيغة: {"final": "إجابتك"}.'
        )
        messages.insert(0, {"role": "system", "content": instructions})
        for _ in range(self.max_steps):
            raw = self._call_model(messages).strip()
            try:
                parsed = json.loads(raw)
            except json.JSONDecodeError:
                return raw if self._critic_ok(raw) else "تم حجب الرد بواسطة المدقّق الأمني."
            if "final" in parsed:
                ans = str(parsed["final"])
                return ans if self._critic_ok(ans) else "تم حجب الرد بواسطة المدقّق الأمني."
            tname = parsed.get("tool")
            targs = parsed.get("args") or {}
            if tname not in self.tools:
                messages.append({"role": "tool", "content": f"أداة غير موجودة: {tname}"})
                continue
            try:
                result = self.tools[tname](**targs)
                messages.append({"role": "tool", "content": json.dumps(result, ensure_ascii=False)})
            except Exception as e:
                messages.append({"role": "tool", "content": f"خطأ في الأداة: {e}"})
        return "وصلت إلى الحد الأقصى للخطوات دون إجابة نهائية."
