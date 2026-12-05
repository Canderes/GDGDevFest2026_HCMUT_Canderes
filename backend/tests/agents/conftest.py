"""Shared fixtures for M2 Agents tests (SQLite + MOCK_AI=true, $0 token)."""

from __future__ import annotations

from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from core.auth import DEMO_USER_ID
from core.config import get_settings
from core.dependencies import reset_gateway
from core.vertex_gateway import _deterministic_embedding
from db.base import Base
from db.models import Document, DocumentChunk
from db.seed import COURSE_DSA_ID, seed_demo_data
from db.session import get_engine, get_session_factory, reset_engine
from main import create_app


@pytest_asyncio.fixture
async def app_and_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_m2_agents.db"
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
        doc = Document(
            course_id=COURSE_DSA_ID,
            user_id=DEMO_USER_ID,
            doc_type="slides",
            filename="CO2003_Slide_Ch05_AVL.pdf",
            sha256_hash="seed-agents-avl-slide-sha256",
            storage_uri="local://seed/CO2003_Slide_Ch05_AVL.pdf",
            page_count=20,
            status="READY",
        )
        session.add(doc)
        await session.flush()
        content = (
            "Cây nhị phân tìm kiếm (BST) có tính chất khóa trái nhỏ hơn gốc và khóa phải lớn hơn gốc. "
            "Cây AVL là BST tự cân bằng với hệ số cân bằng BF thuộc {-1, 0, 1} sử dụng 4 phép quay LL, RR, LR, RL."
        )
        session.add(
            DocumentChunk(
                document_id=doc.id,
                course_id=COURSE_DSA_ID,
                page_number=14,
                section_title="Chương 5: Cây AVL & BST",
                contextual_prefix="[CO2003 — Slide Chương 5]",
                content=content,
                embedding=_deterministic_embedding(content, output_dim=768),
            )
        )
        await session.commit()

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
