import json
import httpx
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.config import Settings
from app.main import app
from app.services.llm import LLMClient, reset_gemini_rate_limiter


class _SampleOut(BaseModel):
    status: str


def test_settings_auto_selects_gemini_only():
    s = Settings(_env_file=None, gemini_api_key="AIzaFakeKey123", openai_api_key="", anthropic_api_key="")
    assert s.resolved_llm_provider() == "gemini"


async def test_gemini_fallback_on_404_and_429(monkeypatch):
    reset_gemini_rate_limiter()
    calls: list[str] = []

    async def fake_post(self, url: str, json: dict | None = None):  # noqa: A002
        calls.append(url)
        if "gemini-4-hydrogen:" in url or "gemini-3.8-flash:" in url:
            return httpx.Response(404, text="model not found")
        if "gemini-3.1-flash-lite:" in url and len(calls) == 3:
            return httpx.Response(429, headers={"Retry-After": "0"}, text="rate limit")
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": '{"status": "ok"}'}]}}]},
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    client = LLMClient()
    client.settings = Settings(
        _env_file=None,
        llm_provider="gemini",
        gemini_api_key="AIzaFakeKey123",
        gemini_min_interval_seconds=0.0,
    )
    client.provider = "gemini"

    res, mode = await client.generate_json("sys", "usr", _SampleOut)
    assert res is not None
    assert res.status == "ok"
    assert mode == "gemini"
    assert client.last_model_used == "gemini-3.1-flash-lite"
    assert len(calls) == 4


def test_llm_test_endpoint_returns_mock_status_without_keys(monkeypatch):
    monkeypatch.setattr(
        "app.services.llm.get_settings",
        lambda: Settings(_env_file=None, llm_provider="auto", gemini_api_key=""),
    )
    with TestClient(app) as client:
        resp = client.post("/api/llm/test")
        assert resp.status_code == 200
        body = resp.json()
        assert body["ok"] is True
        assert body["provider"] == "mock"
