"""Integration tests for M0 Core v2.1: Health, Register/Onboarding, Calendar CRUD+Sync, Journals, PyMuPDF."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from core.auth import DEMO_USER_ID
from core.config import get_settings
from core.contracts import (
    MAX_BATCH_UPLOAD_FILES,
    MAX_PDF_PAGES,
    MAX_UPLOAD_FILE_BYTES,
    KnowledgeServiceProtocol,
)
from core.dependencies import reset_gateway
from core.stubs import StubKnowledgeService
from db.base import Base
import db.models  # noqa: F401
from db.models import LearningJournal
from db.seed import COURSE_CALC_ID, COURSE_DSA_ID, seed_demo_data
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
        await seed_demo_data(session)  # idempotent check

    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    await reset_engine()
    get_settings.cache_clear()


def test_approved_m1_m2_dependencies_and_upload_limits() -> None:
    import fitz  # PyMuPDF approved for M1 CP1
    from PIL import Image  # Pillow approved for M1/M2 image resize

    assert hasattr(fitz, "open")
    assert hasattr(Image, "new")
    assert MAX_BATCH_UPLOAD_FILES == 10
    assert MAX_UPLOAD_FILE_BYTES == 15 * 1024 * 1024
    assert MAX_PDF_PAGES == 80


@pytest.mark.asyncio
async def test_health_endpoint_matches_m3_flat_and_nested_schema(client: AsyncClient) -> None:
    res = await client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["mockAi"] is True
    assert "m0:core" in body["loadedModules"]
    # Flat M3 fields
    assert body["budgetUsedUsd"] == 0.0
    assert body["budgetCapUsd"] == 5.0
    assert body["budgetTier"] == "NORMAL"
    # Detailed FinOps object
    assert body["budget"]["remainingUsd"] == 5.0
    assert body["budget"]["mode"] == "NORMAL"


@pytest.mark.asyncio
async def test_register_onboarding_and_profile_without_style_tags(client: AsyncClient) -> None:
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "new.student@hcmut.edu.vn",
            "password": "secret123",
            "displayName": "Trần Gia Huy",
            "major": "Kỹ thuật Máy tính (HCMUT)",
            "academicYear": 3,
            "targetGpa": 3.7,
            "backgroundSummary": "Đang ôn gấp môn Hệ điều hành và Mạng máy tính.",
            "initialJournalNote": "Mình muốn ghi chú lại các lỗi sai sau mỗi lần giải đề để không lặp lại.",
        },
    )
    assert reg_res.status_code == 201
    reg = reg_res.json()
    assert reg["onboardingCompleted"] is True
    headers = {"Authorization": f"Bearer {reg['accessToken']}"}

    prof_res = await client.get("/api/v1/profile", headers=headers)
    assert prof_res.status_code == 200
    prof = prof_res.json()
    assert prof["major"] == "Kỹ thuật Máy tính (HCMUT)"
    assert prof["onboardingCompleted"] is True
    assert prof["learningStyle"] is None  # No forced style tags!
    assert "Hệ điều hành" in prof["backgroundSummary"]

    # Initial onboarding journal was automatically recorded
    j_res = await client.get("/api/v1/journals", headers=headers)
    assert j_res.status_code == 200
    journals = j_res.json()
    assert len(journals) == 1
    assert journals[0]["entryType"] == "onboarding_baseline"

    # Onboarding endpoint also works to refine context later
    ob_res = await client.post(
        "/api/v1/profile/onboarding",
        headers=headers,
        json={
            "major": "Khoa học Máy tính (HCMUT)",
            "academicYear": 3,
            "targetGpa": 3.8,
            "backgroundSummary": "Tập trung nâng cao giải thuật và luyện đề giữa kỳ.",
            "initialJournalNote": "Bắt đầu tuần 1 ôn tập.",
        },
    )
    assert ob_res.status_code == 200
    assert ob_res.json()["targetGpa"] == 3.8


@pytest.mark.asyncio
async def test_courses_calendar_full_crud_and_google_sync_standalone(client: AsyncClient) -> None:
    create_res = await client.post(
        "/api/v1/courses",
        json={"code": "CO2011", "title": "Mô hình hóa Toán học", "semester": "HK262", "examDate": "2027-01-15"},
    )
    assert create_res.status_code == 201
    course = create_res.json()

    # Create local calendar event independently (no Google Calendar needed)
    ev_create = await client.post(
        "/api/v1/calendar/events",
        json={
            "courseId": course["id"],
            "eventDate": "2027-01-10",
            "eventTime": "14:00",
            "endTime": "16:00",
            "title": "Ôn tập Mô hình hóa",
            "description": "Tự giải đề 2024",
            "eventType": "study",
        },
    )
    assert ev_create.status_code == 201
    ev = ev_create.json()
    assert ev["source"] == "local"
    assert ev["syncStatus"] == "local_only"

    # Update local event
    ev_patch = await client.patch(
        f"/api/v1/calendar/events/{ev['id']}",
        json={"title": "Ôn tập Mô hình hóa (Đã dời giờ)", "eventTime": "19:30"},
    )
    assert ev_patch.status_code == 200
    assert ev_patch.json()["eventTime"] == "19:30"

    # Sync without OAuth token stays safely in standalone_local mode
    sync_local = await client.post("/api/v1/calendar/google/sync", json={})
    assert sync_local.status_code == 200
    assert sync_local.json()["mode"] == "standalone_local"
    assert sync_local.json()["pendingLocalCount"] >= 4

    # Sync with OAuth token marks local events as synced
    sync_gcal = await client.post(
        "/api/v1/calendar/google/sync",
        json={"accessToken": "mock-google-oauth-token", "calendarId": "primary"},
    )
    assert sync_gcal.status_code == 200
    assert sync_gcal.json()["mode"] == "synced"
    assert sync_gcal.json()["pushedCount"] >= 4

    # Delete local event
    ev_del = await client.delete(f"/api/v1/calendar/events/{ev['id']}")
    assert ev_del.status_code == 204


@pytest.mark.asyncio
async def test_exam_journal_crud_and_progress_delta(client: AsyncClient) -> None:
    # Seed already has 2 exam reflections for COURSE_DSA_ID (6.5 -> 8.2)
    prog_res = await client.get(f"/api/v1/journals/exam-progress?courseId={COURSE_DSA_ID}")
    assert prog_res.status_code == 200
    prog = prog_res.json()
    assert prog["totalAttempts"] == 2
    assert prog["previousScore"] == 6.5
    assert prog["latestScore"] == 8.2
    assert prog["scoreDelta"] == 1.7

    # Add a 3rd exam journal entry (9.0) -> verify scoreDelta updates to +0.8
    create_j = await client.post(
        "/api/v1/journals",
        json={
            "courseId": str(COURSE_DSA_ID),
            "entryType": "exam_reflection",
            "title": "Nhật ký giải đề GK CO2003 — Lần 3",
            "contentMd": "Làm kịp giờ, đúng hết phần cân bằng AVL.",
            "scoreSnapshot": 9.0,
            "confidenceLevel": 5,
            "mistakeTags": [],
        },
    )
    assert create_j.status_code == 201
    jid = create_j.json()["id"]

    prog_res2 = await client.get(f"/api/v1/journals/exam-progress?courseId={COURSE_DSA_ID}")
    assert prog_res2.json()["scoreDelta"] == 0.8

    # Update & delete journal entry
    upd_j = await client.patch(f"/api/v1/journals/{jid}", json={"confidenceLevel": 4})
    assert upd_j.status_code == 200
    assert upd_j.json()["confidenceLevel"] == 4

    del_j = await client.delete(f"/api/v1/journals/{jid}")
    assert del_j.status_code == 204

    # Automatic Exam Journal recording ($0 AI, auto computes scoreDelta & weak topics)
    auto_res = await client.post(
        "/api/v1/journals/auto-exam",
        json={
            "courseId": str(COURSE_DSA_ID),
            "examTitle": "Đề GK #03 CO2003",
            "score10": 9.2,
            "correctCount": 23,
            "totalCount": 25,
            "weakTopics": ["Hash Table Double Hashing"],
        },
    )
    assert auto_res.status_code == 201
    auto_body = auto_res.json()
    assert auto_body["scoreDelta"] == 1.0  # 9.2 - 8.2
    assert auto_body["entry"]["entryType"] == "exam_reflection"
    assert "Tiến bộ +1.0 điểm" in auto_body["entry"]["contentMd"]
    assert auto_body["entry"]["mistakeTags"] == ["Hash Table Double Hashing"]

    # Timeline latest & scoreDelta must stay 100% consistent with auto-exam
    prog_after = await client.get(f"/api/v1/journals/exam-progress?courseId={COURSE_DSA_ID}")
    assert prog_after.json()["latestScore"] == 9.2
    assert prog_after.json()["previousScore"] == 8.2
    assert prog_after.json()["scoreDelta"] == 1.0


@pytest.mark.asyncio
async def test_auto_journal_tie_timestamp_and_course_user_isolation(client: AsyncClient) -> None:
    """Prove deterministic tie-breaking when two records share exact created_at + strict course/user isolation."""
    fixed_ts = datetime(2026, 12, 4, 12, 0, 0, tzinfo=timezone.utc)
    id_low = UUID("20000000-0000-4000-8000-000000000001")
    id_high = UUID("20000000-0000-4000-8000-000000000009")

    factory = get_session_factory()
    async with factory() as session:
        session.add_all(
            [
                LearningJournal(
                    id=id_high,
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_CALC_ID,
                    entry_type="exam_reflection",
                    title="MT1003 Tied Later ID",
                    content_md="Score 7.5",
                    score_snapshot=7.5,
                    created_at=fixed_ts,
                    updated_at=fixed_ts,
                ),
                LearningJournal(
                    id=id_low,
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_CALC_ID,
                    entry_type="exam_reflection",
                    title="MT1003 Tied Earlier ID",
                    content_md="Score 5.0",
                    score_snapshot=5.0,
                    created_at=fixed_ts,
                    updated_at=fixed_ts,
                ),
            ]
        )
        await session.commit()

    # Both exam-progress and auto-exam must agree that id_high (7.5) is the latest under tie-breaker (created_at, id)
    prog = (await client.get(f"/api/v1/journals/exam-progress?courseId={COURSE_CALC_ID}")).json()
    assert prog["latestScore"] == 7.5
    assert prog["previousScore"] == 5.0
    assert prog["scoreDelta"] == 2.5

    auto_calc = (
        await client.post(
            "/api/v1/journals/auto-exam",
            json={
                "courseId": str(COURSE_CALC_ID),
                "examTitle": "MT1003 Next Attempt",
                "score10": 8.5,
                "correctCount": 17,
                "totalCount": 20,
                "weakTopics": [],
            },
        )
    ).json()
    assert auto_calc["scoreDelta"] == 1.0  # 8.5 - 7.5 (NOT mixed with CO2003!)

    # Register another user -> their first CO2003 exam must have scoreDelta=None (no leak from DEMO_USER_ID)
    other_reg = (
        await client.post(
            "/api/v1/auth/register",
            json={"email": "other.sv@hcmut.edu.vn", "password": "pass123", "displayName": "Other SV"},
        )
    ).json()
    other_headers = {"Authorization": f"Bearer {other_reg['accessToken']}"}
    other_auto = (
        await client.post(
            "/api/v1/journals/auto-exam",
            headers=other_headers,
            json={
                "courseId": str(COURSE_DSA_ID),
                "examTitle": "Other SV First Attempt",
                "score10": 7.0,
                "correctCount": 7,
                "totalCount": 10,
                "weakTopics": [],
            },
        )
    ).json()
    assert other_auto["scoreDelta"] is None


@pytest.mark.asyncio
async def test_stub_knowledge_service_satisfies_protocol(client: AsyncClient) -> None:
    factory = get_session_factory()
    async with factory() as session:
        svc = StubKnowledgeService(session=session)
        assert isinstance(svc, KnowledgeServiceProtocol)
        graph = await svc.get_course_graph(COURSE_DSA_ID)
        assert len(graph.nodes) == 2
        assert len(graph.edges) == 1
