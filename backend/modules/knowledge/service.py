"""M1's public KnowledgeServiceProtocol implementation for M0/M2."""

from __future__ import annotations

from uuid import UUID

from core.contracts import ConceptNodeDTO, ExamDnaDTO, GraphDTO, KnowledgeServiceProtocol, SearchChunkDTO
from core.vertex_gateway import VertexGateway
from db.models import ExamDnaReport
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .graph import prerequisite_chain, read_graph
from .schemas import ExamDnaSummary
from .search import search_course


class KnowledgeService(KnowledgeServiceProtocol):
    def __init__(self, session: AsyncSession, gateway: VertexGateway) -> None:
        self.session = session
        self.gateway = gateway

    async def hybrid_search(self, course_id: UUID, query: str, top_k: int = 6) -> list[SearchChunkDTO]:
        return [hit.chunk for hit in await search_course(self.session, self.gateway, course_id, query, top_k)]

    async def get_course_graph(self, course_id: UUID, user_id: UUID | None = None) -> GraphDTO:
        graph, _ = await read_graph(self.session, course_id, user_id)
        return graph

    async def get_prerequisite_chain(
        self, course_id: UUID, concept_node_id: UUID, max_depth: int = 4,
    ) -> list[ConceptNodeDTO]:
        return await prerequisite_chain(self.session, course_id, concept_node_id, max_depth)

    async def get_exam_dna(self, course_id: UUID) -> ExamDnaDTO | None:
        row = await self.session.scalar(select(ExamDnaReport).where(ExamDnaReport.course_id == course_id))
        if row is None or not row.analyzed_exams_count:
            return None
        summary = ExamDnaSummary.model_validate(row.summary_json)
        return ExamDnaDTO(
            course_id=row.course_id, analyzed_exams_count=row.analyzed_exams_count,
            summary=summary.model_dump(mode="json", by_alias=True),
        )
