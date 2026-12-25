"""OMEGA AI LAB V2.0 — Multi-Provider Model Router.

Supports:
- Local Ollama (http://127.0.0.1:11434)
- Google Gemini REST API (key via GEMINI_API_KEY env var — never hardcoded)
- Any OpenAI-compatible HTTP endpoint (key via OMEGA_AI_API_KEY env var)
- Offline MockProvider for automated tests
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Dict, List, Optional, Protocol


class AIProvider(Protocol):
    async def generate(self, prompt: str, system: str = "") -> str:
        ...


class MockProvider:
    """Offline test provider (returns deterministic diagnostic text)."""

    def __init__(self, label: str = "omega-mock") -> None:
        self.label = label

    async def generate(self, prompt: str, system: str = "") -> str:
        preview = prompt.strip().replace("\n", " ")[:120]
        return f"[{self.label}] تم استلام الأمر محلياً (وضع اختبار بدون إنترنت): {preview}"


class OllamaProvider:
    """Local Ollama provider (requires Ollama running on the host computer)."""

    def __init__(self, model: str = "llama3.1", base_url: str = "http://127.0.0.1:11434") -> None:
        self.model = model
        self.base_url = base_url.rstrip("/")

    async def generate(self, prompt: str, system: str = "") -> str:
        payload = {
            "model": self.model,
            "prompt": f"{system}\n\n{prompt}".strip() if system else prompt,
            "stream": False,
        }
        req = urllib.request.Request(
            f"{self.base_url}/api/generate",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return str(data.get("response", ""))
        except urllib.error.URLError as exc:
            raise RuntimeError(f"تعذّر الاتصال بخادم Ollama المحلي ({self.base_url}): {exc}") from exc


class GeminiProvider:
    """Google Gemini REST API adapter (reads GEMINI_API_KEY from environment)."""

    def __init__(self, model: str = "gemini-2.5-flash", api_key_env: str = "GEMINI_API_KEY") -> None:
        self.model = model
        self.api_key_env = api_key_env

    async def generate(self, prompt: str, system: str = "") -> str:
        api_key = os.getenv(self.api_key_env, "").strip()
        if not api_key:
            raise RuntimeError(f"مفتاح Gemini غير مضبوط في متغير البيئة: {self.api_key_env}")

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"
        body: Dict[str, object] = {
            "contents": [{"parts": [{"text": prompt}]}]
        }
        if system:
            body["systemInstruction"] = {"parts": [{"text": system}]}

        req = urllib.request.Request(
            url,
            data=json.dumps(body).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": api_key,
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                cands = data.get("candidates", [])
                if not cands:
                    return ""
                parts = cands[0].get("content", {}).get("parts", [])
                return "".join(str(p.get("text", "")) for p in parts)
        except urllib.error.URLError as exc:
            raise RuntimeError(f"تعذّر الاتصال بواجهة Gemini: {exc}") from exc


class OpenAICompatibleProvider:
    """Generic OpenAI-compatible chat completions adapter (no hardcoded keys)."""

    def __init__(
        self,
        model: str,
        endpoint_url: str,
        api_key_env: str = "OMEGA_AI_API_KEY",
    ) -> None:
        self.model = model
        self.endpoint_url = endpoint_url
        self.api_key_env = api_key_env

    async def generate(self, prompt: str, system: str = "") -> str:
        api_key = os.getenv(self.api_key_env, "").strip()
        if not api_key:
            raise RuntimeError(f"مفتاح API غير مضبوط في متغير البيئة: {self.api_key_env}")

        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": prompt})

        payload = {"model": self.model, "messages": messages}
        req = urllib.request.Request(
            self.endpoint_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                choices = data.get("choices", [])
                if not choices:
                    return ""
                return str(choices[0].get("message", {}).get("content", ""))
        except urllib.error.URLError as exc:
            raise RuntimeError(f"خطأ في الاتصال بمزوّد الذكاء الاصطناعي: {exc}") from exc


class ModelRouter:
    """Registry and dispatcher for multiple AI model providers."""

    def __init__(self) -> None:
        self.providers: Dict[str, AIProvider] = {}
        self.descriptions: Dict[str, str] = {}

    def register(self, name: str, provider: AIProvider, description: str = "") -> None:
        if not name or not name.strip():
            raise ValueError("Provider name cannot be empty")
        key = name.strip()
        self.providers[key] = provider
        self.descriptions[key] = description

    def list_providers(self) -> List[Dict[str, str]]:
        return [
            {"name": k, "description": self.descriptions.get(k, "")}
            for k in sorted(self.providers.keys())
        ]

    async def ask(self, model: str, prompt: str, system: str = "") -> str:
        provider: Optional[AIProvider] = self.providers.get(model)
        if provider is None:
            raise ValueError(f"Model not configured: {model}")
        return await provider.generate(prompt, system=system)


def build_default_router() -> ModelRouter:
    router = ModelRouter()
    router.register(
        "mock",
        MockProvider("omega-local-mock"),
        "وضع اختبار محلي بدون إنترنت أو مفاتيح",
    )
    router.register(
        "ollama-llama3",
        OllamaProvider(model=os.getenv("OMEGA_OLLAMA_MODEL", "llama3.1")),
        "نموذج محلي مجاني عبر Ollama (يتطلب تشغيل Ollama على الحاسوب)",
    )
    router.register(
        "gemini-flash",
        GeminiProvider(model=os.getenv("OMEGA_GEMINI_MODEL", "gemini-2.5-flash")),
        "واجهة Google Gemini (المفتاح عبر متغير البيئة GEMINI_API_KEY)",
    )
    endpoint = os.getenv("OMEGA_AI_ENDPOINT", "").strip()
    if endpoint:
        router.register(
            "cloud-openai-compat",
            OpenAICompatibleProvider(
                model=os.getenv("OMEGA_AI_MODEL", "gpt-4o-mini"),
                endpoint_url=endpoint,
                api_key_env="OMEGA_AI_API_KEY",
            ),
            "مزوّد سحابي متوافق مع واجهة OpenAI (المفتاح عبر متغير البيئة OMEGA_AI_API_KEY)",
        )
    return router
