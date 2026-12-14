import json
import re
from typing import TypeVar
import httpx
from pydantic import BaseModel

from app.config import get_settings


T = TypeVar("T", bound=BaseModel)


def _strip_code_fences(raw: str) -> str:
    cleaned = raw.strip()
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
    if match:
        return match.group(1).strip()
    return cleaned


class LLMClient:
    """Unified JSON-mode LLM client with multi-provider support and safe heuristic fallback."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.provider = self.settings.resolved_llm_provider()

    def is_live(self) -> bool:
        return self.provider in {"gemini", "openai", "anthropic", "ollama"}

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: type[T],
    ) -> tuple[T | None, str]:
        """Generate structured JSON validated by `schema`. Returns (model_or_None, mode_label)."""
        if not self.is_live():
            return None, "heuristic"

        raw_text: str | None = None
        try:
            if self.provider == "gemini":
                raw_text = await self._call_gemini(system_prompt, user_prompt)
            elif self.provider == "openai":
                raw_text = await self._call_openai(system_prompt, user_prompt)
            elif self.provider == "anthropic":
                raw_text = await self._call_anthropic(system_prompt, user_prompt)
            elif self.provider == "ollama":
                raw_text = await self._call_ollama(system_prompt, user_prompt)
        except Exception:
            return None, "heuristic"

        if not raw_text:
            return None, "heuristic"

        try:
            parsed = json.loads(_strip_code_fences(raw_text))
            return schema.model_validate(parsed), self.provider
        except Exception:
            return None, "heuristic"

    async def _call_gemini(self, system_prompt: str, user_prompt: str) -> str | None:
        model = self.settings.llm_model or "gemini-2.5-flash"
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent?key={self.settings.gemini_api_key}"
        )
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.3,
                "responseMimeType": "application/json",
            },
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code >= 400:
                return None
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                return None
            parts = candidates[0].get("content", {}).get("parts", [])
            return parts[0].get("text") if parts else None

    async def _call_openai(self, system_prompt: str, user_prompt: str) -> str | None:
        model = self.settings.llm_model or "gpt-4o-mini"
        payload = {
            "model": model,
            "temperature": 0.3,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {self.settings.openai_api_key}"},
                json=payload,
            )
            if resp.status_code >= 400:
                return None
            data = resp.json()
            return data["choices"][0]["message"]["content"]

    async def _call_anthropic(self, system_prompt: str, user_prompt: str) -> str | None:
        model = self.settings.llm_model or "claude-3-5-sonnet-latest"
        payload = {
            "model": model,
            "max_tokens": 1800,
            "temperature": 0.3,
            "system": f"{system_prompt}\nRespond ONLY with valid JSON.",
            "messages": [{"role": "user", "content": user_prompt}],
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": self.settings.anthropic_api_key,
                    "anthropic-version": "2023-06-01",
                },
                json=payload,
            )
            if resp.status_code >= 400:
                return None
            data = resp.json()
            blocks = data.get("content") or []
            return blocks[0].get("text") if blocks else None

    async def _call_ollama(self, system_prompt: str, user_prompt: str) -> str | None:
        model = self.settings.llm_model or "llama3.1"
        url = f"{self.settings.ollama_base_url.rstrip('/')}/api/chat"
        payload = {
            "model": model,
            "format": "json",
            "stream": False,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code >= 400:
                return None
            data = resp.json()
            return data.get("message", {}).get("content")
