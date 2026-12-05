"""Shared fixtures for M2 Learning tests (SQLite + MOCK_AI=true, $0 token)."""

from __future__ import annotations

from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from core.config import get_settings
from core.dependencies import reset_gateway
from db.base import Base
import db.models  # noqa: F401
from db.seed import seed_demo_data
from db.session import get_engine, get_session_factory, reset_engine
from main import create_app


@pytest_asyncio.fixture
async def app_and_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_m2_learning.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file}")
    monkeypatch.setenv("MOCK_AI", "true")
    monkeypatch.setenv("ALLOW_DEMO_FALLBACK", "true")
    get_settings.cache_clear()
    reset_gateway()
    await reset_engine()

    async with get_engine().begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with get_session_factory()() as session:
        await seed_demo_data(session)

    app = create_app()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield app, ac

    await reset_engine()
    get_settings.cache_clear()
    reset_gateway()


@pytest_asyncio.fixture
async def client(app_and_client):
    _app, ac = app_and_client
    return ac


@pytest_asyncio.fixture
async def auth_headers(client: AsyncClient) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"email": "sinh.vien@hcmut.edu.vn", "password": "hcmut2026"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['accessToken']}"}
