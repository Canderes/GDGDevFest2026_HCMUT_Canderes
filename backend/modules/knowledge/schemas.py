"""Wire types for document intake."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from core.contracts import BatchRejectedItemDTO, ConceptEdgeDTO
from core.schemas import CamelModel
from pydantic import Field

DocType = Literal["slides", "curr", "exam"]
UploadDocType = Literal["auto", "slides", "curr", "exam"]
DocStatus = Literal["UPLOADED", "PARSING_PAGES", "EMBEDDING_CHUNKS", "EXTRACTING_GRAPH", "READY", "FAILED"]
EMBED_DIM = 768


class DocumentItem(CamelModel):
    id: UUID
    course_id: UUID
    doc_type: DocType
    detected_doc_type: DocType
    filename: str
    sha256_hash: str
    page_count: int
    status: DocStatus
    failed_step: str | None
    error_message: str | None
    deduplicated: bool = False
    created_at: datetime


class BatchUploadResult(CamelModel):
    items: list[DocumentItem]
    rejected: list[BatchRejectedItemDTO]


class SearchRequest(CamelModel):
    query: str = Field(min_length=1, max_length=4000)
    top_k: int = Field(default=6, ge=1, le=50)


class SearchChunkItem(CamelModel):
    id: UUID
    source_file: str
    page_number: int
    section_title: str
    snippet: str
    rrf_score: float
    match_source: Literal["hybrid", "vector", "fts"]


class GraphPosition(CamelModel):
    x: float
    y: float


class GraphCitation(CamelModel):
    file: str
    pages: list[int]


class GraphNodeItem(CamelModel):
    id: UUID
    course_id: UUID
    concept_key: str
    label: str
    summary: str
    chapter: str
    exam_weight: float
    is_exam_hotspot: bool
    mastery_score: float
    heatmap_color: Literal["red", "yellow", "green"]
    attempts_count: int
    source_citations: list[GraphCitation]
    position: GraphPosition


class CourseGraphItem(CamelModel):
    course_id: UUID
    nodes: list[GraphNodeItem]
    edges: list[ConceptEdgeDTO]
