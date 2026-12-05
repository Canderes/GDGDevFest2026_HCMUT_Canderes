"""
Default StubKnowledgeService so M2 (Agents & Learning Engine) can run and test
in parallel immediately before M1 merges `backend/modules/knowledge/service.py`.
"""

from __future__ import annotations

from uuid import UUID, uuid5, NAMESPACE_DNS

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.contracts import ConceptEdgeDTO, ConceptNodeDTO, ExamDnaDTO, GraphDTO, SearchChunkDTO
from db.models import ConceptEdge, ConceptNode, ExamDnaReport


def _mastery_color(score: float) -> str:
    if score >= 0.8:
        return "green"
    if score >= 0.5:
        return "yellow"
    return "red"


class StubKnowledgeService:
    """Fallback implementation of KnowledgeServiceProtocol backed by DB or deterministic demo data."""

    def __init__(self, session: AsyncSession | None = None) -> None:
        self.session = session

    async def hybrid_search(
        self,
        course_id: UUID,
        query: str,
        top_k: int = 6,
    ) -> list[SearchChunkDTO]:
        chunk_id = uuid5(NAMESPACE_DNS, f"stub-chunk-{course_id}-{query[:20]}")
        doc_id = uuid5(NAMESPACE_DNS, f"stub-doc-{course_id}")
        return [
            SearchChunkDTO(
                chunk_id=chunk_id,
                document_id=doc_id,
                filename="Slide_Chuong5_AVL_HCMUT.pdf",
                page_number=14,
                section_title="Cân bằng cây AVL (Stub)",
                contextual_prefix="Môn CO2003 — Chương 5 Cây cân bằng",
                content=(
                    f"[STUB RAG] Nội dung liên quan tới '{query}': "
                    "Hệ số cân bằng BF = h(Left) - h(Right) ∈ {-1, 0, 1}. "
                    "Khi mất cân bằng thực hiện 1 trong 4 phép quay LL, RR, LR, RL."
                ),
                rrf_score=0.92,
            )
        ][:top_k]

    async def get_course_graph(
        self,
        course_id: UUID,
        user_id: UUID | None = None,
    ) -> GraphDTO:
        if self.session is not None:
            nodes = (
                await self.session.execute(select(ConceptNode).where(ConceptNode.course_id == course_id))
            ).scalars().all()
            edges = (
                await self.session.execute(select(ConceptEdge).where(ConceptEdge.course_id == course_id))
            ).scalars().all()
            if nodes:
                return GraphDTO(
                    course_id=course_id,
                    nodes=[
                        ConceptNodeDTO(
                            id=n.id,
                            course_id=n.course_id,
                            concept_key=n.concept_key,
                            label=n.label,
                            summary=n.summary,
                            chapter=n.chapter,
                            exam_weight=n.exam_weight,
                            is_exam_hotspot=n.is_exam_hotspot,
                            mastery_score=0.45,
                            heatmap_color=_mastery_color(0.45),  # type: ignore[arg-type]
                            source_citations=n.source_citations_json or [],
                            pos_x=n.pos_x,
                            pos_y=n.pos_y,
                        )
                        for n in nodes
                    ],
                    edges=[
                        ConceptEdgeDTO(
                            id=e.id,
                            source_node_id=e.source_node_id,
                            target_node_id=e.target_node_id,
                            edge_type=e.edge_type,  # type: ignore[arg-type]
                            weight=e.weight,
                        )
                        for e in edges
                    ],
                )

        n1 = uuid5(NAMESPACE_DNS, f"stub-node-bst-{course_id}")
        n2 = uuid5(NAMESPACE_DNS, f"stub-node-avl-{course_id}")
        return GraphDTO(
            course_id=course_id,
            nodes=[
                ConceptNodeDTO(
                    id=n1,
                    course_id=course_id,
                    concept_key="bst_fundamentals",
                    label="Cây nhị phân tìm kiếm (BST)",
                    summary="Nền tảng BST trước khi học cây AVL.",
                    chapter="Chương 4",
                    exam_weight=0.22,
                    is_exam_hotspot=False,
                    mastery_score=0.72,
                    heatmap_color="yellow",
                    pos_x=100.0,
                    pos_y=120.0,
                ),
                ConceptNodeDTO(
                    id=n2,
                    course_id=course_id,
                    concept_key="avl_rotations",
                    label="Cây AVL & 4 Phép quay",
                    summary="Trọng tâm đề thi giữa kỳ & cuối kỳ.",
                    chapter="Chương 5",
                    exam_weight=0.41,
                    is_exam_hotspot=True,
                    mastery_score=0.35,
                    heatmap_color="red",
                    pos_x=420.0,
                    pos_y=120.0,
                ),
            ],
            edges=[
                ConceptEdgeDTO(
                    id=uuid5(NAMESPACE_DNS, f"stub-edge-{course_id}"),
                    source_node_id=n1,
                    target_node_id=n2,
                    edge_type="PREREQUISITE",
                    weight=1.0,
                )
            ],
        )

    async def get_prerequisite_chain(
        self,
        course_id: UUID,
        concept_node_id: UUID,
        max_depth: int = 4,
    ) -> list[ConceptNodeDTO]:
        graph = await self.get_course_graph(course_id)
        return graph.nodes[: max(1, min(max_depth, len(graph.nodes)))]

    async def get_exam_dna(self, course_id: UUID) -> ExamDnaDTO | None:
        if self.session is not None:
            report = (
                await self.session.execute(select(ExamDnaReport).where(ExamDnaReport.course_id == course_id))
            ).scalar_one_or_none()
            if report is not None:
                return ExamDnaDTO(
                    course_id=course_id,
                    analyzed_exams_count=report.analyzed_exams_count,
                    summary=report.summary_json or {},
                )
        return ExamDnaDTO(
            course_id=course_id,
            analyzed_exams_count=2,
            summary={
                "hotspots": [
                    {"conceptKey": "avl_rotations", "label": "Cây AVL & 4 Phép quay", "weight": 0.41},
                    {"conceptKey": "bst_fundamentals", "label": "Cây BST", "weight": 0.22},
                ],
                "note": "Dữ liệu Stub M0 — sẽ tự động thay thế khi M1 triển khai Exam DNA Analyzer.",
            },
        )
