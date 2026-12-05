"""Integration tests for deterministic Study Planner, Workspace Cached Lessons, and 4-Q Closed-Book Quiz."""

from __future__ import annotations

import pytest
from httpx import AsyncClient

from db.seed import COURSE_DSA_ID


@pytest.mark.asyncio
async def test_schedules_auto_plan_and_done_triggers_auto_journal(client: AsyncClient) -> None:
    # Seed already includes starter schedules
    list_res = await client.get("/api/v1/calendar/schedules")
    assert list_res.status_code == 200
    initial = list_res.json()
    assert len(initial) >= 2
    assert "priorityBreakdown" in initial[0]

    # Auto-plan generates prioritized sessions for CO2003 ($0 AI)
    plan_res = await client.post(f"/api/v1/courses/{COURSE_DSA_ID}/calendar/auto-plan")
    assert plan_res.status_code == 200
    planned = plan_res.json()
    assert len(planned) >= 1
    first_sched = planned[0]
    assert first_sched["status"] == "PLANNED"
    assert first_sched["priorityScore"] > 0

    # Marking a schedule DONE automatically writes a milestone entry to Learning Journal
    before_journals = (await client.get("/api/v1/journals?entryType=milestone")).json()
    patch_res = await client.patch(
        f"/api/v1/calendar/schedules/{first_sched['id']}",
        json={"status": "DONE"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "DONE"

    after_journals = (await client.get("/api/v1/journals?entryType=milestone")).json()
    assert len(after_journals) == len(before_journals) + 1


@pytest.mark.asyncio
async def test_workspace_lessons_db_cache_and_closed_book_quiz_submit(client: AsyncClient) -> None:
    schedules = (await client.get(f"/api/v1/calendar/schedules?courseId={COURSE_DSA_ID}")).json()
    sched_id = schedules[0]["id"]

    # 1st call generates and caches lessons in `concept_lessons`
    res1 = await client.post(f"/api/v1/schedules/{sched_id}/lessons")
    assert res1.status_code == 200
    units1 = res1.json()
    assert len(units1) >= 1
    unit = units1[0]
    assert len(unit["quiz"]) == 4
    assert "formal_theory" in unit["contentByStyle"]
    assert "visual_examples" in unit["contentByStyle"]
    assert "practice_first" in unit["contentByStyle"]

    # 2nd call hits DB cache and returns identical lesson ID ($0 AI)
    res2 = await client.post(f"/api/v1/schedules/{sched_id}/lessons")
    assert res2.status_code == 200
    assert res2.json()[0]["id"] == unit["id"]

    # Submit all 4 correct answers -> 100% score + auto study_reflection journal
    answers = {q["id"]: q["correctIndex"] for q in unit["quiz"]}
    quiz_res = await client.post(
        f"/api/v1/lessons/{unit['id']}/quiz/submit",
        json={"answers": answers},
    )
    assert quiz_res.status_code == 200
    qbody = quiz_res.json()
    assert qbody["score"] == 100.0
    assert qbody["correctCount"] == 4
    assert qbody["totalCount"] == 4

    journals = (await client.get("/api/v1/journals?entryType=study_reflection")).json()
    assert any(unit["title"] in j["title"] for j in journals)
