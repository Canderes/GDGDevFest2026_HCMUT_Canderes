"""M2 Learning routes — Exam Studio (auto-mounted under /api/v1 by backend/main.py)."""

from __future__ import annotations

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from core.auth import get_current_user_id
from core.contracts import KnowledgeServiceProtocol
from core.dependencies import get_db, get_gateway, get_knowledge_service
from core.vertex_gateway import VertexGateway
from modules.learning.access import get_owned_course
from modules.learning.exam_service import exam_to_out, generate_mock_exam, list_mock_exams, submit_mock_exam
from modules.learning.schemas import (
    GenerateMockExamRequest,
    MockExamOut,
    SubmitMockExamRequest,
    SubmitMockExamResponse,
)

router = APIRouter(prefix="/api/v1", tags=["M2 Learning"])


@router.get(
    "/courses/{course_id}/mock-exams",
    response_model=list[MockExamOut],
    response_model_by_alias=True,
)
async def get_mock_exams(
    course_id: UUID,
    period: Literal["midterm", "final"] | None = Query(default=None),
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> list[MockExamOut]:
    await get_owned_course(session, course_id, user_id)
    exams = await list_mock_exams(session, user_id=user_id, course_id=course_id, period=period)
    return [exam_to_out(e) for e in exams]


@router.post(
    "/courses/{course_id}/mock-exams/generate",
    response_model=MockExamOut,
    response_model_by_alias=True,
    status_code=201,
)
async def post_generate_mock_exam(
    course_id: UUID,
    body: GenerateMockExamRequest,
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db),
    gateway: VertexGateway = Depends(get_gateway),
    knowledge: KnowledgeServiceProtocol = Depends(get_knowledge_service),
) -> MockExamOut:
    course = await get_owned_course(session, course_id, user_id)
    exam = await generate_mock_exam(
        session=session,
        gateway=gateway,
        knowledge=knowledge,
        user_id=user_id,
        course=course,
        req=body,
    )
    return exam_to_out(exam)


@router.post(
    "/mock-exams/{exam_id}/submit",
    response_model=SubmitMockExamResponse,
    response_model_by_alias=True,
)
async def post_submit_mock_exam(
    exam_id: UUID,
    body: SubmitMockExamRequest,
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> SubmitMockExamResponse:
    return await submit_mock_exam(session, user_id=user_id, exam_id=exam_id, body=body)
