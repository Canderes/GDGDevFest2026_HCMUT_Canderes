"""Shared FastAPI dependency injection providers for M0, M1, and M2."""

from __future__ import annotations

import importlib
from collections.abc import AsyncGenerator

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from core.auth import get_current_user_id
from core.contracts import KnowledgeServiceProtocol, StorageAdapterProtocol
from core.storage import get_storage_adapter
from core.stubs import StubKnowledgeService
from core.vertex_gateway import VertexGateway
from db.models import TokenUsageLog
from db.session import get_db_session, get_session_factory

# Required SSE headers so Cloudflare / Cloud Run / Nginx proxies never buffer streaming events
SSE_RESPONSE_HEADERS: dict[str, str] = {
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}

_gateway_singleton: VertexGateway | None = None


async def _persist_usage_log(payload: dict) -> None:
    """Persist live Google AI token usage to `token_usage_logs` (best-effort)."""
    try:
        factory = get_session_factory()
        async with factory() as session:
            session.add(TokenUsageLog(**payload))
            await session.commit()
    except Exception:
        # Never break the user response if telemetry DB write fails
        return


def get_gateway() -> VertexGateway:
    """Return singleton VertexGateway shared across M0, M1, and M2."""
    global _gateway_singleton
    if _gateway_singleton is None:
        _gateway_singleton = VertexGateway(_usage_recorder=_persist_usage_log)
    return _gateway_singleton


def reset_gateway() -> None:
    """Reset singleton gateway (for unit tests overriding Settings/MOCK_AI)."""
    global _gateway_singleton
    _gateway_singleton = None


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async for session in get_db_session():
        yield session


def get_knowledge_service(
    session: AsyncSession = Depends(get_db),
    gateway: VertexGateway = Depends(get_gateway),
) -> KnowledgeServiceProtocol:
    """
    Auto-wires M1's real `KnowledgeService` as soon as `backend/modules/knowledge/service.py` exists.
    Falls back seamlessly to `StubKnowledgeService` so M2 can develop & test in parallel!
    """
    try:
        mod = importlib.import_module("modules.knowledge.service")
        service_cls = getattr(mod, "KnowledgeService", None)
        if service_cls is not None:
            try:
                return service_cls(session=session, gateway=gateway)
            except TypeError:
                return service_cls(session)
    except ModuleNotFoundError:
        pass
    return StubKnowledgeService(session=session)


__all__ = [
    "SSE_RESPONSE_HEADERS",
    "get_current_user_id",
    "get_db",
    "get_gateway",
    "get_knowledge_service",
    "get_storage_adapter",
    "reset_gateway",
    "StorageAdapterProtocol",
]
