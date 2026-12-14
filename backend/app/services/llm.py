import asyncio
import json
import re
import time
from typing import TypeVar
import httpx
from pydantic import BaseModel

from app.config import get_settings


T = TypeVar("T", bound=BaseModel)

# Ordered Gemini free-tier friendly models (primary Gemini 4 workhorse -> 3.8/3.1 -> rolling alias)
GEMINI_FREE_FALLBACK_MODELS: tuple[str, ...] = (
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest",
)

_GEMINI_LOCK = asyncio.Lock()
_LAST_GEMINI_CALL_MONOTONIC = 0.0


class _PingResponse(BaseModel):
    status: str


def _strip_code_fences(raw: str) -> str:
    cleaned = raw.strip()
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
    if match:
        return match.group(1).strip()
    return cleaned


def reset_gemini_rate_limiter() -> None:
    """Reset in-memory Gemini pacing timestamp (primarily for tests)."""
    global _LAST_GEMINI_CALL_MONOTONIC
    _LAST_GEMINI_CALL_MONOTONIC = 0.0


class LLMClient:
    """Unified JSON-mode LLM client with Gemini free-tier pacing, fallback, and heuristic safety."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self.provider = self.settings.resolved_llm_provider()
        self.last_model_used: str | None = None
        self.last_error: str | None = None

    def is_live(self) -> bool:
        return self.provider in {"gemini", "openai", "anthropic", "ollama"}

    def _gemini_model_candidates(self) -> list[str]:
        candidates: list[str] = []
        if self.settings.llm_model:
            candidates.append(self.settings.llm_model.strip())
        for m in GEMINI_FREE_FALLBACK_MODELS:
            if m not in candidates:
                candidates.append(m)
        return candidates

    async def ping(self) -> dict[str, str | bool | None]:
        """Run a tiny JSON round-trip to verify credentials and model availability."""
        if not self.is_live():
            return {
                "ok": True,
                "provider": "mock",
                "model": "heuristic",
                "error": "No live API key configured; running in zero-cost heuristic mode.",
            }
        res, mode = await self.generate_json(
            "Return strict JSON matching {\"status\": \"ok\"}.",
            "Ping check.",
            _PingResponse,
        )
        return {
            "ok": res is not None,
            "provider": mode if res is not None else self.provider,
            "model": self.last_model_used,
            "error": None if res is not None else (self.last_error or "Unknown LLM error"),
        }

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: type[T],
    ) -> tuple[T | None, str]:
        """Generate structured JSON validated by `schema`. Returns (model_or_None, mode_label)."""
        self.last_error = None
        self.last_model_used = None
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
        except Exception as exc:
            self.last_error = str(exc)
            return None, "heuristic"

        if not raw_text:
            return None, "heuristic"

        try:
            parsed = json.loads(_strip_code_fences(raw_text))
            return schema.model_validate(parsed), self.provider
        except Exception as exc:
            self.last_error = f"JSON validation error: {exc}"
            return None, "heuristic"

    async def _pace_gemini_request(self) -> None:
        """Throttle Gemini calls so free-tier RPM limits are respected across batch runs."""
        global _LAST_GEMINI_CALL_MONOTONIC
        min_interval = max(0.0, float(self.settings.gemini_min_interval_seconds))
        async with _GEMINI_LOCK:
            now = time.monotonic()
            elapsed = now - _LAST_GEMINI_CALL_MONOTONIC
            if _LAST_GEMINI_CALL_MONOTONIC > 0 and elapsed < min_interval:
                await asyncio.sleep(min_interval - elapsed)
            _LAST_GEMINI_CALL_MONOTONIC = time.monotonic()

    async def _call_gemini(self, system_prompt: str, user_prompt: str) -> str | None:
        models = self._gemini_model_candidates()
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.3,
                "responseMimeType": "application/json",
            },
        }

        async with httpx.AsyncClient(timeout=35.0) as client:
            for model in models:
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model}:generateContent?key={self.settings.gemini_api_key}"
                )
                for attempt in range(2):
                    await self._pace_gemini_request()
                    resp = await client.post(url, json=payload)

                    if resp.status_code == 200:
                        data = resp.json()
                        candidates = data.get("candidates") or []
                        if not candidates:
                            self.last_error = f"{model}: empty candidates response"
                            break
                        parts = candidates[0].get("content", {}).get("parts", [])
                        text = parts[0].get("text") if parts else None
                        if text:
                            self.last_model_used = model
                            return text
                        self.last_error = f"{model}: missing text in candidate parts"
                        break

                    if resp.status_code == 429:
                        retry_after = resp.headers.get("Retry-After")
                        wait_s = 4.0 * (attempt + 1)
                        if retry_after and retry_after.isdigit():
                            wait_s = min(15.0, max(1.0, float(retry_after)))
                        self.last_error = f"{model}: HTTP 429 rate-limited"
                        if attempt == 0:
                            await asyncio.sleep(wait_s)
                            continue
                        # Move to next free-tier model (e.g. flash-lite separate quota)
                        break

                    if resp.status_code in {400, 404}:
                        # Likely deprecated/unavailable model name or invalid API key
                        err_body = resp.text[:200]
                        self.last_error = f"{model}: HTTP {resp.status_code} ({err_body})"
                        if "API_KEY_INVALID" in err_body or "API key not valid" in err_body:
                            return None
                        break

                    if resp.status_code in {401, 403}:
                        self.last_error = f"HTTP {resp.status_code}: check GEMINI_API_KEY permissions"
                        return None

                    self.last_error = f"{model}: HTTP {resp.status_code}"
                    break

        return None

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
                self.last_error = f"OpenAI HTTP {resp.status_code}"
                return None
            self.last_model_used = model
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
                self.last_error = f"Anthropic HTTP {resp.status_code}"
                return None
            self.last_model_used = model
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
                self.last_error = f"Ollama HTTP {resp.status_code}"
                return None
            self.last_model_used = model
            data = resp.json()
            return data.get("message", {}).get("content")
