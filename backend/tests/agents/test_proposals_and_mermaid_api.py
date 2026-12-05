"""Integration tests for idempotent HITL Proposals (confirm/reject) and 1-shot Mermaid Repair."""

from __future__ import annotations

import pytest
from httpx import AsyncClient

from core.auth import DEMO_USER_ID
from db.models import AgentProposal
from db.seed import COURSE_DSA_ID
from db.session import get_session_factory


@pytest.mark.asyncio
async def test_hitl_proposal_confirm_is_idempotent_and_reject_works(client: AsyncClient) -> None:
    factory = get_session_factory()
    async with factory() as session:
        session.add_all(
            [
                AgentProposal(
                    proposal_id="prop-demo-confirm",
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_DSA_ID,
                    action_type="PROPOSE_SCHEDULE",
                    payload_json={
                        "sessions": [
                            {
                                "title": "Phiên HITL ôn cây AVL",
                                "scheduledDate": "2026-12-10",
                                "durationMinutes": 45,
                                "priorityScore": 0.91,
                            }
                        ]
                    },
                    status="PENDING",
                ),
                AgentProposal(
                    proposal_id="prop-demo-reject",
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_DSA_ID,
                    action_type="PROPOSE_SCHEDULE",
                    payload_json={"sessions": []},
                    status="PENDING",
                ),
            ]
        )
        await session.commit()

    # 1st confirm commits schedule
    c1 = await client.post("/api/v1/proposals/prop-demo-confirm/confirm")
    assert c1.status_code == 200
    assert c1.json() == {"ok": True, "alreadyCommitted": False}

    # 2nd confirm is idempotent -> alreadyCommitted=True, no duplicate schedule row
    c2 = await client.post("/api/v1/proposals/prop-demo-confirm/confirm")
    assert c2.status_code == 200
    assert c2.json() == {"ok": True, "alreadyCommitted": True}

    schedules = (await client.get(f"/api/v1/calendar/schedules?courseId={COURSE_DSA_ID}")).json()
    hitl_rows = [s for s in schedules if s["proposalId"] == "prop-demo-confirm:0"]
    assert len(hitl_rows) == 1

    # Reject works cleanly
    rj = await client.post("/api/v1/proposals/prop-demo-reject/reject")
    assert rj.status_code == 200
    assert rj.json() == {"ok": True}


@pytest.mark.asyncio
async def test_mermaid_repair_returns_valid_flowchart_under_mock_ai(client: AsyncClient) -> None:
    res = await client.post(
        "/api/v1/mermaid/repair",
        json={"brokenCode": "graph TD\nA ->", "parserError": "Expecting node"},
    )
    assert res.status_code == 200
    repaired = res.json()["repairedCode"]
    assert repaired.startswith("flowchart TD")
    assert "-->" in repaired
