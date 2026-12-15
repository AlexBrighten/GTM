from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env (root or backend/)."""

    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    llm_provider: str = "auto"
    llm_model: str = ""
    gemini_api_key: str = ""
    gemini_min_interval_seconds: float = 4.0
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    ollama_base_url: str = "http://localhost:11434"

    github_token: str = ""
    hunter_api_key: str = ""
    apollo_api_key: str = ""
    resend_api_key: str = ""

    dry_run: bool = True
    database_url: str = f"sqlite:///{(ROOT_DIR / 'gtm_engine.db').as_posix()}"
    http_timeout_seconds: float = 12.0
    user_agent: str = "GTM-Pitch-Engine/0.1 (research-assistant)"

    def resolved_llm_provider(self) -> str:
        """Resolve 'auto' to an active provider with credentials, or 'mock'."""
        prov = (self.llm_provider or "auto").strip().lower()
        if prov != "auto":
            return prov
        if self.gemini_api_key:
            return "gemini"
        if self.openai_api_key:
            return "openai"
        if self.anthropic_api_key:
            return "anthropic"
        return "mock"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached singleton settings instance."""
    return Settings()
