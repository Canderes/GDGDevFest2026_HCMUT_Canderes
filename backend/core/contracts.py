"""Public cross-module Protocols & DTOs (M0 -> M1 <-> M2) per specs/00-shared-contracts.md."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal, Protocol, runtime_checkable
from uuid import UUID

from core.schemas import CamelModel

# Locked shared upload limits (synchronized across M0, M1 CP1 & M3 PR #1)
MAX_BATCH_UPLOAD_FILES = 10
MAX_UPLOAD_FILE_BYTES = 15 * 1024 * 1024  # 15 MiB
MAX_PDF_PAGES = 80

BatchRejectCode = Literal[
    "FILE_TOO_LARGE",
    "TOO_MANY_PAGES",
    "INVALID_PDF",
    "BUDGET_EXCEEDED",
    "UPSTREAM_AI_ERROR",
    "STORAGE_ERROR",
]


class BatchRejectedItemDTO(CamelModel):
    index: int
    filename: str
    code: BatchRejectCode
    reason: str


class SearchChunkDTO(CamelModel):
    chunk_id: UUID
    document_id: UUID
    filename: str
    page_number: int
    section_title: str = ""
    contextual_prefix: str = ""
    content: str
    rrf_score: float = 0.0


class ConceptNodeDTO(CamelModel):
    id: UUID
    course_id: UUID
    concept_key: str
    label: str
    summary: str = ""
    chapter: str = ""
    exam_weight: float = 0.0
    is_exam_hotspot: bool = False
    mastery_score: float = 0.0
    heatmap_color: Literal["red", "yellow", "green"] = "red"
    source_citations: list[dict[str, Any]] = []
    pos_x: float = 0.0
    pos_y: float = 0.0


class ConceptEdgeDTO(CamelModel):
    id: UUID
    source_node_id: UUID
    target_node_id: UUID
    edge_type: Literal["PREREQUISITE", "PART_OF", "RELATED"] = "PREREQUISITE"
    weight: float = 1.0


class GraphDTO(CamelModel):
    course_id: UUID
    nodes: list[ConceptNodeDTO]
    edges: list[ConceptEdgeDTO]


class ExamDnaDTO(CamelModel):
    course_id: UUID
    analyzed_exams_count: int
    summary: dict[str, Any]


@runtime_checkable
class KnowledgeServiceProtocol(Protocol):
    """
    Public interface that M1 implements at `backend/modules/knowledge/service.py` (`KnowledgeService`).
    M2 ONLY interacts with M1 through this protocol (Rule 02).
    """

    async def hybrid_search(
        self,
        course_id: UUID,
        query: str,
        top_k: int = 6,
    ) -> list[SearchChunkDTO]: ...

    async def get_course_graph(
        self,
        course_id: UUID,
        user_id: UUID | None = None,
    ) -> GraphDTO: ...

    async def get_prerequisite_chain(
        self,
        course_id: UUID,
        concept_node_id: UUID,
        max_depth: int = 4,
    ) -> list[ConceptNodeDTO]: ...

    async def get_exam_dna(self, course_id: UUID) -> ExamDnaDTO | None: ...


@dataclass
class StoredObject:
    storage_uri: str
    sha256_hash: str
    size_bytes: int


@runtime_checkable
class StorageAdapterProtocol(Protocol):
    """Pluggable storage interface supporting Local FS (dev), Cloudflare R2, and GCS."""

    async def save_bytes(self, relative_key: str, data: bytes, content_type: str = "application/octet-stream") -> StoredObject: ...

    async def read_bytes(self, storage_uri: str) -> bytes: ...

    async def delete(self, storage_uri: str) -> None: ...
