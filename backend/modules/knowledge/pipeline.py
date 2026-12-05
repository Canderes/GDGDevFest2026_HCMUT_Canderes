"""Durable CP2 stage state with request-independent background sessions."""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass
from uuid import UUID

from core.contracts import StorageAdapterProtocol
from core.schemas import AppError
from core.vertex_gateway import VertexGateway
from db.models import Course, Document, DocumentChunk
from db.session import get_session_factory
from sqlalchemy import delete, insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from .exam_dna import analyze_exam_dna
from .graph import extract_course_graph
from .parsing import extract_chunks
from .schemas import EMBED_DIM

logger = logging.getLogger(__name__)
EMBED_BATCH = 16
STAGES = ("PARSING_PAGES", "EMBEDDING_CHUNKS", "EXTRACTING_GRAPH")
_STEP_ERRORS = {
    "PARSING_PAGES": "Không đọc được nội dung PDF.",
    "EMBEDDING_CHUNKS": "Không lập được chỉ mục ngữ nghĩa.",
    "EXTRACTING_GRAPH": "Không trích được bản đồ kiến thức.",
}


@dataclass(frozen=True)
class DocumentJob:
    id: UUID
    course_id: UUID
    user_id: UUID
    filename: str
    storage_uri: str
    doc_type: str
    course_title: str


async def _claim(session: AsyncSession, document_id: UUID) -> tuple[DocumentJob, str] | None:
    result = await session.execute(
        select(Document, Course.title).join(Course, Course.id == Document.course_id)
        .where(Document.id == document_id, Document.status == "UPLOADED")
    )
    row = result.one_or_none()
    if row is None:
        return None
    doc, title = row
    stage = doc.failed_step if doc.failed_step in STAGES else STAGES[0]
    job = DocumentJob(doc.id, doc.course_id, doc.user_id, doc.filename, doc.storage_uri, doc.doc_type, title)
    claim = await session.execute(
        update(Document).where(Document.id == document_id, Document.status == "UPLOADED")
        .values(status=stage, failed_step=None, error_message=None).returning(Document.id)
    )
    won = claim.scalar_one_or_none()
    await session.commit()
    return (job, stage) if won is not None else None


async def _set_stage(session: AsyncSession, job: DocumentJob, stage: str) -> None:
    await session.execute(update(Document).where(Document.id == job.id).values(status=stage))
    await session.commit()


async def _parse(session: AsyncSession, job: DocumentJob, storage: StorageAdapterProtocol, gateway: VertexGateway) -> None:
    data = await storage.read_bytes(job.storage_uri)
    chunks = await extract_chunks(data, course=job.course_title, filename=job.filename, user_id=job.user_id, gateway=gateway)
    # Replace the parsed chunks and advance together so retry never sees a half-written parse.
    await session.execute(delete(DocumentChunk).where(DocumentChunk.document_id == job.id))
    # Bulk insert only fields we own. PostgreSQL generates content_tsv; the
    # shared ORM mapping does not mark it as generated. Omitted embedding is SQL NULL.
    await session.execute(insert(DocumentChunk), [
        {
            "document_id": job.id, "course_id": job.course_id, "page_number": chunk.page,
            "section_title": chunk.section, "contextual_prefix": chunk.prefix, "content": chunk.content,
        } for chunk in chunks
    ])
    await _set_stage(session, job, "EMBEDDING_CHUNKS")


async def _embed(session: AsyncSession, job: DocumentJob, gateway: VertexGateway) -> None:
    while True:
        pending = list((await session.scalars(
            select(DocumentChunk).where(DocumentChunk.document_id == job.id, DocumentChunk.embedding.is_(None))
            .order_by(DocumentChunk.page_number, DocumentChunk.id).limit(EMBED_BATCH)
        )).all())
        if not pending:
            await _set_stage(session, job, "EXTRACTING_GRAPH")
            return
        entries = [(chunk.id, f"{chunk.contextual_prefix}\n{chunk.content}") for chunk in pending]
        await session.rollback()  # No DB transaction across provider calls.
        vectors = await gateway.embed_texts(
            [text for _, text in entries], task_type="RETRIEVAL_DOCUMENT", output_dim=EMBED_DIM,
            user_id=job.user_id, module="m1",
        )
        if len(vectors) != len(entries) or any(
            len(vector) != EMBED_DIM or not all(math.isfinite(value) for value in vector) or not any(vector)
            for vector in vectors
        ):
            raise ValueError("Unexpected embedding response shape or values.")
        for (chunk_id, _), vector in zip(entries, vectors, strict=True):
            await session.execute(update(DocumentChunk).where(DocumentChunk.id == chunk_id).values(embedding=vector))
        await session.commit()


async def process_document(document_id: UUID, storage: StorageAdapterProtocol, gateway: VertexGateway) -> None:
    async with get_session_factory()() as session:
        claimed = await _claim(session, document_id)
        if claimed is None:
            return
        job, stage = claimed
        try:
            if stage == "PARSING_PAGES":
                await _parse(session, job, storage, gateway)
                stage = "EMBEDDING_CHUNKS"
            if stage == "EMBEDDING_CHUNKS":
                await _embed(session, job, gateway)
                stage = "EXTRACTING_GRAPH"
            if job.doc_type == "exam":
                await analyze_exam_dna(session, gateway, course_id=job.course_id, user_id=job.user_id, active_exam=job.id)
            else:
                await extract_course_graph(session, job, gateway)
                await _set_stage(session, job, "READY")
        except Exception as exc:
            await session.rollback()
            reason = (
                "Không phân tích được đề thi."
                if stage == "EXTRACTING_GRAPH" and job.doc_type == "exam" else _STEP_ERRORS[stage]
            )
            if isinstance(exc, AppError) and exc.code == "BUDGET_EXCEEDED":
                reason += " Đã hết ngân sách AI."
            elif isinstance(exc, AppError) and exc.code == "UPSTREAM_AI_ERROR":
                reason += " Dịch vụ AI tạm thời không khả dụng."
            logger.warning("CP2 document %s failed at %s (%s)", job.id, stage, type(exc).__name__)
            await session.execute(
                update(Document).where(Document.id == job.id)
                .values(status="FAILED", failed_step=stage, error_message=reason)
            )
            await session.commit()
            return
        if job.doc_type in {"curr", "slides"}:
            try:
                await analyze_exam_dna(session, gateway, course_id=job.course_id, user_id=job.user_id)
            except Exception as exc:
                await session.rollback()
                logger.warning("Exam DNA backfill for course %s failed (%s)", job.course_id, type(exc).__name__)
