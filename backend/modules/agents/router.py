"""M2 Agents routes — chat stream (auto-mounted under /api/v1 by backend/main.py)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from core.auth import get_current_user_id
from core.contracts import KnowledgeServiceProtocol
from core.dependencies import SSE_RESPONSE_HEADERS, get_db, get_gateway, get_knowledge_service
from core.vertex_gateway import VertexGateway
from modules.agents.chat_service import prepare_chat, stream_chat_events
from modules.agents.proposals_and_mermaid import (
    MermaidRepairRequest,
    MermaidRepairResponse,
    ProposalConfirmResponse,
    ProposalRejectResponse,
    confirm_proposal,
    reject_proposal,
    repair_mermaid_code,
)
from modules.agents.schemas import ChatStreamRequest
from modules.learning.access import get_owned_course

router = APIRouter(prefix="/api/v1", tags=["M2 Agents"])


@router.post("/courses/{course_id}/chat/stream")
async def post_chat_stream(
    course_id: UUID,
    body: ChatStreamRequest,
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db),
    gateway: VertexGateway = Depends(get_gateway),
    knowledge: KnowledgeServiceProtocol = Depends(get_knowledge_service),
) -> StreamingResponse:
    course = await get_owned_course(session, course_id, user_id)
    ctx = await prepare_chat(session=session, knowledge=knowledge, user_id=user_id, course=course, body=body)
    return StreamingResponse(
        stream_chat_events(ctx, gateway),
        media_type="text/event-stream",
        headers=SSE_RESPONSE_HEADERS,
    )


@router.post(
    "/proposals/{proposal_id}/confirm",
    response_model=ProposalConfirmResponse,
    response_model_by_alias=True,
)
async def post_confirm_proposal(
    proposal_id: str,
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> ProposalConfirmResponse:
    return await confirm_proposal(session, user_id=user_id, proposal_id=proposal_id)


@router.post(
    "/proposals/{proposal_id}/reject",
    response_model=ProposalRejectResponse,
    response_model_by_alias=True,
)
async def post_reject_proposal(
    proposal_id: str,
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db),
) -> ProposalRejectResponse:
    return await reject_proposal(session, user_id=user_id, proposal_id=proposal_id)


@router.post(
    "/mermaid/repair",
    response_model=MermaidRepairResponse,
    response_model_by_alias=True,
)
async def post_repair_mermaid(
    body: MermaidRepairRequest,
    user_id: UUID = Depends(get_current_user_id),
    gateway: VertexGateway = Depends(get_gateway),
) -> MermaidRepairResponse:
    return await repair_mermaid_code(gateway, user_id=user_id, body=body)
