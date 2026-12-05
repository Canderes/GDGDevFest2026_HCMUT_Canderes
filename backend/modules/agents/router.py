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
