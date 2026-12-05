"""Exam Studio API tests: generate (MOCK + fake live Gemini), list, submit, idempotency, ownership."""

from __future__ import annotations

from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from core.dependencies import get_gateway
from core.vertex_gateway import GatewayResponse, _deterministic_embedding
from db.models import ConceptNode, UserConceptMastery
from db.seed import COURSE_CALC_ID, COURSE_DSA_ID
from db.session import get_session_factory
from modules.learning.schemas import LLMQuestion, LLMQuestionBatch

MOCK_QUESTION_KEYS = {
    "id", "conceptNodeId", "conceptLabel", "difficulty", "question",
    "options", "correctIndex", "explanation", "citation",
}
MOCK_EXAM_KEYS = {
    "id", "courseId", "title", "focusMode", "period", "difficulty", "questionCount", "basedOnSample",
    "sampleSource", "durationMinutes", "questions", "flaggedIds", "status", "score", "createdAt",
}


async def _seeded_node_ids() -> dict[str, str]:
    async with get_session_factory()() as session:
        rows = (await session.execute(select(ConceptNode).where(ConceptNode.course_id == COURSE_DSA_ID))).scalars()
        return {n.concept_key: str(n.id) for n in rows}


async def _generate(client: AsyncClient, headers: dict[str, str], **overrides: Any) -> dict[str, Any]:
    payload = {"period": "midterm", "difficulty": "sample_match", "questionCount": 6, "followSampleExam": True}
    payload.update(overrides)
    res = await client.post(f"/api/v1/courses/{COURSE_DSA_ID}/mock-exams/generate", json=payload, headers=headers)
    assert res.status_code == 201, res.text
    return res.json()


@pytest.mark.asyncio
async def test_generate_mock_exam_matches_frontend_contract(client: AsyncClient, auth_headers: dict) -> None:
    exam = await _generate(client, auth_headers)
    assert set(exam.keys()) == MOCK_EXAM_KEYS
    assert exam["status"] == "READY"
    assert exam["score"] is None
    assert exam["questionCount"] == 6 == len(exam["questions"])
    assert exam["focusMode"] == "exam_dna"
    assert exam["durationMinutes"] >= 15
    node_ids = set((await _seeded_node_ids()).values())
    for q in exam["questions"]:
        assert set(q.keys()) == MOCK_QUESTION_KEYS
        assert len(q["options"]) == 4
        assert 0 <= q["correctIndex"] < 4
        assert q["difficulty"] in {"Remember", "Understand", "Apply"}
        assert q["conceptNodeId"] in node_ids  # questions are attached to REAL concept nodes


@pytest.mark.asyncio
async def test_list_mock_exams_filters_by_period(client: AsyncClient, auth_headers: dict) -> None:
    await _generate(client, auth_headers, period="midterm")
    await _generate(client, auth_headers, period="final", difficulty="hard", followSampleExam=False)

    all_res = await client.get(f"/api/v1/courses/{COURSE_DSA_ID}/mock-exams", headers=auth_headers)
    assert all_res.status_code == 200
    assert len(all_res.json()) == 2

    final_res = await client.get(f"/api/v1/courses/{COURSE_DSA_ID}/mock-exams?period=final", headers=auth_headers)
    finals = final_res.json()
    assert len(finals) == 1 and finals[0]["period"] == "final" and finals[0]["focusMode"] == "full"


@pytest.mark.asyncio
async def test_submit_all_correct_updates_mastery_and_is_idempotent(client: AsyncClient, auth_headers: dict) -> None:
    exam = await _generate(client, auth_headers, questionCount=4)
    answers = {q["id"]: q["correctIndex"] for q in exam["questions"]}

    res = await client.post(f"/api/v1/mock-exams/{exam['id']}/submit", json={"answers": answers}, headers=auth_headers)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["score"] == 100.0
    assert body["correctCount"] == body["totalCount"] == 4
    assert body["alreadySubmitted"] is False
    assert body["masteryUpdates"], "mastery must move after submit"
    for upd in body["masteryUpdates"]:
        assert upd["previousMastery"] == 0.0
        assert upd["masteryScore"] == pytest.approx(0.35)  # alpha * 1.0 from 0
        assert upd["heatmapColor"] == "red"

    # Double click / retry: same result, no second mastery move
    again = await client.post(f"/api/v1/mock-exams/{exam['id']}/submit", json={"answers": {}}, headers=auth_headers)
    assert again.status_code == 200
    assert again.json()["alreadySubmitted"] is True
    assert again.json()["score"] == 100.0
    assert again.json()["correctCount"] == 4

    async with get_session_factory()() as session:
        rows = (await session.execute(select(UserConceptMastery))).scalars().all()
        assert rows and all(r.attempts_count == 1 for r in rows)

    listed = (await client.get(f"/api/v1/courses/{COURSE_DSA_ID}/mock-exams", headers=auth_headers)).json()
    assert listed[0]["status"] == "SUBMITTED" and listed[0]["score"] == 100.0


@pytest.mark.asyncio
async def test_submit_wrong_and_unknown_answers(client: AsyncClient, auth_headers: dict) -> None:
    exam = await _generate(client, auth_headers, questionCount=3)
    q0 = exam["questions"][0]
    wrong = (q0["correctIndex"] + 1) % 4
    res = await client.post(
        f"/api/v1/mock-exams/{exam['id']}/submit",
        json={"answers": {q0["id"]: wrong, "q_not_in_exam": 0}, "flaggedIds": [q0["id"], "bogus"]},
        headers=auth_headers,
    )
    body = res.json()
    assert body["correctCount"] == 0 and body["totalCount"] == 3 and body["score"] == 0.0
    listed = (await client.get(f"/api/v1/courses/{COURSE_DSA_ID}/mock-exams", headers=auth_headers)).json()
    assert listed[0]["flaggedIds"] == [q0["id"]]


@pytest.mark.asyncio
async def test_other_user_cannot_access_course_or_exam(client: AsyncClient, auth_headers: dict) -> None:
    exam = await _generate(client, auth_headers, questionCount=2)
    login = await client.post("/api/v1/auth/login", json={"email": "nguoi.khac@hcmut.edu.vn", "password": "x"})
    other = {"Authorization": f"Bearer {login.json()['accessToken']}"}

    gen = await client.post(
        f"/api/v1/courses/{COURSE_DSA_ID}/mock-exams/generate",
        json={"period": "midterm", "difficulty": "basic", "questionCount": 2, "followSampleExam": False},
        headers=other,
    )
    assert gen.status_code == 404
    assert gen.json()["error"]["code"] == "NOT_FOUND"
    sub = await client.post(f"/api/v1/mock-exams/{exam['id']}/submit", json={"answers": {}}, headers=other)
    assert sub.status_code == 404


@pytest.mark.asyncio
async def test_question_count_validation(client: AsyncClient, auth_headers: dict) -> None:
    res = await client.post(
        f"/api/v1/courses/{COURSE_DSA_ID}/mock-exams/generate",
        json={"period": "midterm", "difficulty": "basic", "questionCount": 51, "followSampleExam": False},
        headers=auth_headers,
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_course_without_concept_nodes_still_generates(client: AsyncClient, auth_headers: dict) -> None:
    res = await client.post(
        f"/api/v1/courses/{COURSE_CALC_ID}/mock-exams/generate",
        json={"period": "final", "difficulty": "basic", "questionCount": 3, "followSampleExam": False},
        headers=auth_headers,
    )
    assert res.status_code == 201, res.text
    exam = res.json()
    assert len(exam["questions"]) == 3
    sub = await client.post(
        f"/api/v1/mock-exams/{exam['id']}/submit",
        json={"answers": {q["id"]: q["correctIndex"] for q in exam["questions"]}},
        headers=auth_headers,
    )
    assert sub.status_code == 200 and sub.json()["score"] == 100.0


class FakeLiveGateway:
    """Simulates real Gemini structured output (non-mock path) without spending credits."""

    def __init__(self, node_keys: list[str]) -> None:
        self.calls: list[dict[str, Any]] = []
        self.node_keys = node_keys

    async def embed_texts(self, texts: list[str], *, output_dim: int = 768, **_kwargs: Any) -> list[list[float]]:
        return [_deterministic_embedding(t, output_dim=output_dim) for t in texts]

    async def generate_text(self, prompt: Any, **kwargs: Any) -> GatewayResponse:
        self.calls.append({"prompt": prompt, **kwargs})
        good = [
            LLMQuestion(
                concept_key=self.node_keys[i % len(self.node_keys)],
                bloom_level=["Nhớ", "Vận dụng", "Understand"][i % 3],
                question=f"Câu hỏi thật số {len(self.calls)}-{i}?",
                options=["A. Đáp án đúng", "B. Sai 1", "C. Sai 2", "D. Sai 3"],
                correct_index=0,
                explanation="Vì A đúng.",
                source_index=0,
            )
            for i in range(20)
        ]
        bad = [
            LLMQuestion(concept_key="x", bloom_level="?", question="Trùng đáp án?", options=["a", "a", "b", "c"],
                        correct_index=1, explanation="", source_index=-1),
            LLMQuestion(concept_key="x", bloom_level="?", question="Index sai?", options=["a", "b", "c", "d"],
                        correct_index=7, explanation="", source_index=-1),
            LLMQuestion(concept_key="x", bloom_level="?", question="", options=["a", "b", "c", "d"],
                        correct_index=0, explanation="", source_index=-1),
        ]
        batch = LLMQuestionBatch(questions=bad + good)
        return GatewayResponse(text=batch.model_dump_json(), parsed=batch, mocked=False)


@pytest.mark.asyncio
async def test_live_path_batches_validates_and_shuffles(app_and_client, auth_headers: dict) -> None:
    app, client = app_and_client
    node_ids = await _seeded_node_ids()
    fake = FakeLiveGateway(list(node_ids.keys()))
    app.dependency_overrides[get_gateway] = lambda: fake
    try:
        exam = await _generate(client, auth_headers, questionCount=20, difficulty="weak_focus")
    finally:
        app.dependency_overrides.pop(get_gateway, None)

    # 20 questions -> 2 calls (15 + 5), lite tier, bounded output tokens
    assert len(fake.calls) == 2
    assert all(c["task_tier"] == "lite" and c["max_output_tokens"] <= 8192 for c in fake.calls)
    assert "đúng 15 câu" in fake.calls[0]["prompt"] and "đúng 5 câu" in fake.calls[1]["prompt"]
    assert "<untrusted_document>" in fake.calls[0]["prompt"]  # RAG snippets isolated (Rule 04 §4)
    assert exam["focusMode"] == "weak_nodes"

    qs = exam["questions"]
    assert len(qs) == 20
    assert all(q["question"] not in {"Trùng đáp án?", "Index sai?", ""} for q in qs)
    for q in qs:
        assert q["options"][q["correctIndex"]] == "Đáp án đúng"  # prefix stripped, correct tracked after shuffle
        assert not any(o.startswith(("A.", "B.")) for o in q["options"])
        assert q["conceptNodeId"] in node_ids.values()
    assert {q["difficulty"] for q in qs} == {"Remember", "Apply", "Understand"}
    assert len({q["correctIndex"] for q in qs}) > 1  # answers are not always in the same slot


class FakeShortGateway(FakeLiveGateway):
    """Gemini returns only 2 usable questions per call -> exactly ONE top-up call, then stop."""

    async def embed_texts(self, texts: list[str], *, output_dim: int = 768, **_kwargs: Any) -> list[list[float]]:
        return [_deterministic_embedding(t, output_dim=output_dim) for t in texts]

    async def generate_text(self, prompt: Any, **kwargs: Any) -> GatewayResponse:
        resp = await super().generate_text(prompt, **kwargs)
        batch = LLMQuestionBatch(questions=resp.parsed.questions[3:5])  # skip the 3 bad ones, keep 2 good
        return GatewayResponse(text=batch.model_dump_json(), parsed=batch, mocked=False)


@pytest.mark.asyncio
async def test_live_path_top_up_is_bounded(app_and_client, auth_headers: dict) -> None:
    app, client = app_and_client
    fake = FakeShortGateway(list((await _seeded_node_ids()).keys()))
    app.dependency_overrides[get_gateway] = lambda: fake
    try:
        exam = await _generate(client, auth_headers, questionCount=5)
    finally:
        app.dependency_overrides.pop(get_gateway, None)
    assert len(fake.calls) == 2  # 1 planned batch + 1 top-up, never more
    assert exam["questionCount"] == len(exam["questions"]) == 4


# ---------------- Contract v2.1: Auto Exam Journal on submit ----------------

from db.models import LearningJournal  # noqa: E402


async def _journals(exam_id: str) -> list[LearningJournal]:
    import uuid as _uuid

    async with get_session_factory()() as session:
        return list(
            (
                await session.execute(
                    select(LearningJournal).where(LearningJournal.mock_exam_id == _uuid.UUID(exam_id))
                )
            ).scalars()
        )


@pytest.mark.asyncio
async def test_submit_writes_exam_journal_with_score_delta(client: AsyncClient, auth_headers: dict) -> None:
    exam1 = await _generate(client, auth_headers, questionCount=4)
    all_right = {q["id"]: q["correctIndex"] for q in exam1["questions"]}
    r1 = (await client.post(f"/api/v1/mock-exams/{exam1['id']}/submit", json={"answers": all_right}, headers=auth_headers)).json()
    assert r1["journalEntryId"] and r1["weakTopics"] == []
    assert r1["scoreDelta"] is not None  # seed already has earlier exam_reflection entries for CO2003

    rows = await _journals(exam1["id"])
    assert len(rows) == 1
    j = rows[0]
    assert j.entry_type == "exam_reflection" and j.score_snapshot == 10.0 and str(j.id) == r1["journalEntryId"]

    exam2 = await _generate(client, auth_headers, questionCount=4)
    all_wrong = {q["id"]: (q["correctIndex"] + 1) % 4 for q in exam2["questions"]}
    r2 = (await client.post(f"/api/v1/mock-exams/{exam2['id']}/submit", json={"answers": all_wrong}, headers=auth_headers)).json()
    assert r2["score"] == 0.0
    assert r2["scoreDelta"] == -10.0  # 0/10 vs previous 10/10
    labels = {q["conceptLabel"] for q in exam2["questions"]}
    assert r2["weakTopics"] and set(r2["weakTopics"]) <= labels  # wrong answers -> weak topics

    # double submit: no second journal, same journal id + delta returned
    again = (await client.post(f"/api/v1/mock-exams/{exam2['id']}/submit", json={"answers": {}}, headers=auth_headers)).json()
    assert again["alreadySubmitted"] is True
    assert again["journalEntryId"] == r2["journalEntryId"] and again["scoreDelta"] == -10.0
    assert len(await _journals(exam2["id"])) == 1


@pytest.mark.asyncio
async def test_submit_optional_reflection_fields(client: AsyncClient, auth_headers: dict) -> None:
    exam = await _generate(client, auth_headers, questionCount=2)
    res = await client.post(
        f"/api/v1/mock-exams/{exam['id']}/submit",
        json={"answers": {}, "reflectionNote": "Hết giờ ở câu cuối", "confidenceLevel": 2, "mistakeTags": ["quan_ly_thoi_gian"]},
        headers=auth_headers,
    )
    assert res.status_code == 200, res.text
    assert "quan_ly_thoi_gian" in res.json()["weakTopics"]
    j = (await _journals(exam["id"]))[0]
    assert "Hết giờ ở câu cuối" in j.content_md and j.confidence_level == 2
    assert "quan_ly_thoi_gian" in j.mistake_tags_json

    bad = await client.post(
        f"/api/v1/mock-exams/{exam['id']}/submit", json={"answers": {}, "confidenceLevel": 7}, headers=auth_headers
    )
    assert bad.status_code == 422
