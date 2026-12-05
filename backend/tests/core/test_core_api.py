"""Integration tests for M0 Core FastAPI routes, 18-group DB schema, seed, and StubKnowledgeService."""

from __future__ import annotations

from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from core.config import get_settings
from core.contracts import KnowledgeServiceProtocol
from core.dependencies import reset_gateway
from core.stubs import StubKnowledgeService
from db.base import Base
import db.models  # noqa: F401
from db.seed import COURSE_DSA_ID, seed_demo_data
from db.session import get_engine, get_session_factory, reset_engine
from main import create_app


@pytest_asyncio.fixture
async def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_canderes.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file}")
    monkeypatch.setenv("MOCK_AI", "true")
    monkeypatch.setenv("ALLOW_DEMO_FALLBACK", "true")
    get_settings.cache_clear()
    reset_gateway()
    await reset_engine()

    engine = get_engine()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    factory = get_session_factory()
    async with factory() as session:
        await seed_demo_data(session)
        # Verify seed is idempotent on second run
        await seed_demo_data(session)

    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    await reset_engine()
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_health_endpoint_returns_camel_case_and_budget(client: AsyncClient) -> None:
    res = await client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["mockAi"] is True
    assert "m0:core" in body["loadedModules"]
    assert body["budget"]["remainingUsd"] == 5.0
    assert body["budget"]["mode"] == "NORMAL"


@pytest.mark.asyncio
async def test_auth_login_and_profile_update(client: AsyncClient) -> None:
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "sinh.vien@hcmut.edu.vn", "password": "hcmut2026"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["accessToken"]
    headers = {"Authorization": f"Bearer {token}"}

    prof_res = await client.get("/api/v1/profile", headers=headers)
    assert prof_res.status_code == 200
    assert prof_res.json()["learningStyle"] == "visual_examples"

    upd_res = await client.put(
        "/api/v1/profile",
        headers=headers,
        json={"major": "Kỹ thuật Phần mềm (HCMUT)", "targetGpa": 3.85, "learningStyle": "practice_first"},
    )
    assert upd_res.status_code == 200
    updated = upd_res.json()
    assert updated["major"] == "Kỹ thuật Phần mềm (HCMUT)"
    assert updated["targetGpa"] == 3.85
    assert updated["learningStyle"] == "practice_first"


@pytest.mark.asyncio
async def test_courses_and_calendar_events_crud(client: AsyncClient) -> None:
    # Seeded 2 HCMUT courses exist
    list_res = await client.get("/api/v1/courses")
    assert list_res.status_code == 200
    courses = list_res.json()
    assert len(courses) >= 2

    # Create a new course with semester & examDate
    create_res = await client.post(
        "/api/v1/courses",
        json={"code": "CO2011", "title": "Mô hình hóa Toán học", "semester": "HK262", "examDate": "2027-01-15"},
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["code"] == "CO2011"
    assert created["semester"] == "HK262"
    assert created["examDate"] == "2027-01-15"

    # Calendar events CRUD
    ev_create = await client.post(
        "/api/v1/calendar/events",
        json={
            "courseId": created["id"],
            "eventDate": "2027-01-10",
            "eventTime": "14:00",
            "title": "Ôn tập Mô hình hóa",
            "eventType": "study",
        },
    )
    assert ev_create.status_code == 201
    assert ev_create.json()["eventType"] == "study"

    ev_list = await client.get("/api/v1/calendar/events")
    assert ev_list.status_code == 200
    assert len(ev_list.json()) >= 4


@pytest.mark.asyncio
async def test_stub_knowledge_service_satisfies_protocol(client: AsyncClient) -> None:
    factory = get_session_factory()
    async with factory() as session:
        svc = StubKnowledgeService(session=session)
        assert isinstance(svc, KnowledgeServiceProtocol)
        graph = await svc.get_course_graph(COURSE_DSA_ID)
        assert len(graph.nodes) == 2
        assert len(graph.edges) == 1
        chunks = await svc.hybrid_search(COURSE_DSA_ID, "AVL rotation", top_k=3)
        assert len(chunks) == 1
        dna = await svc.get_exam_dna(COURSE_DSA_ID)
        assert dna is not None
        assert dna.analyzed_exams_count >= 1
