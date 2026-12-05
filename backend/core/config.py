"""Centralized application settings for Canderes StudyOS (M0 Core)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[2] / ".env"


def normalize_async_database_url(raw_url: str) -> str:
    """
    Normalize Neon / Supabase PostgreSQL connection strings for SQLAlchemy + asyncpg:
    - `postgres://` / `postgresql://` -> `postgresql+asyncpg://`
    - `sslmode=require|verify-full|verify-ca` -> `ssl=require` (asyncpg does not accept sslmode)
    - drops unsupported `channel_binding` query param
    """
    url = raw_url.strip()
    if url.startswith("sqlite"):
        return url
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]

    parts = urlsplit(url)
    if not parts.query:
        return url

    params: list[tuple[str, str]] = []
    has_ssl = False
    for k, v in parse_qsl(parts.query, keep_blank_values=True):
        kl = k.lower()
        if kl == "channel_binding":
            continue
        if kl == "sslmode":
            if v.lower() in ("require", "verify-ca", "verify-full", "prefer"):
                params.append(("ssl", "require"))
                has_ssl = True
            elif v.lower() == "disable":
                params.append(("ssl", "disable"))
                has_ssl = True
            continue
        if kl == "ssl":
            has_ssl = True
        params.append((k, v))

    # Deduplicate ssl if both ssl and sslmode appeared
    if has_ssl:
        deduped: list[tuple[str, str]] = []
        seen_ssl = False
        for k, v in params:
            if k.lower() == "ssl":
                if seen_ssl:
                    continue
                seen_ssl = True
            deduped.append((k, v))
        params = deduped

    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(params), parts.fragment))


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
    # Comma-separated backup Google AI keys from teammates (supports optional `vertex:<key>` or `gemini:<key>` prefix)
    google_backup_api_keys: str = ""
    google_standard_model: str = "gemini-2.5-flash"
    google_lite_model: str = "gemini-2.5-flash-lite"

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
    def normalized_database_url(self) -> str:
        return normalize_async_database_url(self.database_url)

    @property
    def backup_api_keys_list(self) -> list[tuple[bool, str]]:
        """
        Parse GOOGLE_BACKUP_API_KEYS into list of (use_vertexai, api_key).
        Prefixes:
          - `vertex:<key>` -> Vertex AI Express API key (vertexai=True)
          - `gemini:<key>` -> Gemini Developer API key (vertexai=False)
          - `<key>` (no prefix) -> defaults to Gemini Developer API key (vertexai=False)
        """
        parsed: list[tuple[bool, str]] = []
        for raw in self.google_backup_api_keys.split(","):
            item = raw.strip()
            if not item:
                continue
            if item.lower().startswith("vertex:"):
                key = item.split(":", 1)[1].strip()
                if key:
                    parsed.append((True, key))
            elif item.lower().startswith("gemini:"):
                key = item.split(":", 1)[1].strip()
                if key:
                    parsed.append((False, key))
            else:
                parsed.append((False, item))
        return parsed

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
