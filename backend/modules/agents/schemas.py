"""M2 Agents wire schemas (camelCase), per specs/00-shared-contracts.md §4-§5."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from core.schemas import CamelModel

ChatChannel = Literal["agent_orb", "qna", "lesson"]


class ChatStreamRequest(CamelModel):
    session_id: str | None = None
    channel: ChatChannel = "agent_orb"
    message: str = Field(min_length=1, max_length=4000)
    active_node_ids: list[str] = Field(default_factory=list, max_length=20)
