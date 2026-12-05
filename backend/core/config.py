"""Centralized application settings for Canderes StudyOS (M0 Core)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Typed environment settings with safe $5 FinOps defaults."""

    model_config = SettingsConfigDict(
        env_file=(str(_ROOT_ENV), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Canderes StudyOS API"
    app_env: str = "development"
    port: int = 8000

    # Database (defaults to local docker-compose postgres; override with Neon/Supabase or sqlite for tests)
    database_url: str = Field(
        default="postgresql+asyncpg://canderes:canderes_dev_pw@localhost:5432/canderes_studyos"
    )

    # Dynamic CORS for localhost + Cloudflare Pages
    allowed_origins: str = "http://localhost:3000,https://canderes.pages.dev"

    # Auth (local JWT HS256)
    jwt_secret: str = "canderes-local-dev-secret-change-me-32chars"
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 72
    allow_demo_fallback: bool = True

    # Google AI / Vertex AI (100% Google AI Models ONLY)
    google_genai_use_vertexai: bool = True
    google_cloud_project: str = ""
    google_cloud_location: str = "us-central1"
    google_api_key: str = ""

    # FinOps $5 USD / member credit guardrails
    mock_ai: bool = True
    budget_total_usd: float = 5.00
    budget_soft_cap_usd: float = 3.50
    budget_hard_cap_usd: float = 4.50

    # Storage adapter (local | r2 | gcs)
    storage_backend: str = "local"
    local_storage_dir: str = "./storage/uploads"
    r2_bucket_name: str = ""
    r2_endpoint_url: str = ""
    gcs_bucket_name: str = ""

    @property
    def allowed_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance (call `get_settings.cache_clear()` in tests after env overrides)."""
    return Settings()
