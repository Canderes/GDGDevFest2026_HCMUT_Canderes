"""Document intake endpoints, mounted automatically by M0."""

from typing import Annotated
from uuid import UUID

from core.contracts import MAX_BATCH_UPLOAD_FILES, BatchRejectedItemDTO, StorageAdapterProtocol
from core.dependencies import get_current_user_id, get_db, get_gateway, get_storage_adapter
from core.schemas import AppError
from core.vertex_gateway import VertexGateway
from db.models import Document, ExamDnaReport
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from .graph import read_graph
from .ingestion import document_item, require_course, upload_pdf
from .pdf_validation import UploadRejected, display_filename
from .pipeline import process_document
from .schemas import BatchUploadResult, CourseGraphItem, DocumentItem, ExamDnaItem, GraphNodeItem, SearchChunkItem, SearchRequest, UploadDocType
from .search import search_course

router = APIRouter(prefix="/courses/{course_id}", tags=["M1 Knowledge"])
User = Annotated[UUID, Depends(get_current_user_id)]
Session = Annotated[AsyncSession, Depends(get_db)]
Gateway = Annotated[VertexGateway, Depends(get_gateway)]
Storage = Annotated[StorageAdapterProtocol, Depends(get_storage_adapter)]
# Ordered by the v2.1 all-rejected priority, not by the multipart order.
_FAILURE_STATUS = {"STORAGE_ERROR": 503, "UPSTREAM_AI_ERROR": 503, "BUDGET_EXCEEDED": 429}


@router.post("/documents", response_model=DocumentItem, status_code=202)
async def upload_document(
    course_id: UUID, user_id: User, session: Session, gateway: Gateway, storage: Storage,
    background_tasks: BackgroundTasks,
    file: Annotated[UploadFile, File()], doc_type: Annotated[UploadDocType, Form()] = "auto",
) -> DocumentItem:
    await require_course(session, course_id, user_id)
    await session.rollback()
    try:
        item = await upload_pdf(session, gateway, storage, course_id, user_id, file, doc_type)
    except UploadRejected as exc:
        status = _FAILURE_STATUS.get(exc.code, 422)
        code = exc.code if status != 422 else "VALIDATION_ERROR"
        raise AppError(code, exc.reason, status_code=status, details={"reasonCode": exc.code}) from exc
    if not item.deduplicated:
        background_tasks.add_task(process_document, item.id, storage, gateway)
    return item


@router.post("/documents/batch", response_model=BatchUploadResult, status_code=202)
async def upload_document_batch(
    course_id: UUID, user_id: User, session: Session, gateway: Gateway, storage: Storage,
    background_tasks: BackgroundTasks,
    files: Annotated[list[UploadFile] | None, File()] = None,
    doc_type: Annotated[UploadDocType, Form()] = "auto",
) -> BatchUploadResult:
    if not files or len(files) > MAX_BATCH_UPLOAD_FILES:
        raise AppError(
            "VALIDATION_ERROR", f"Mỗi lượt cần từ 1 đến {MAX_BATCH_UPLOAD_FILES} tệp.", status_code=400,
            details={"maxFiles": MAX_BATCH_UPLOAD_FILES, "received": len(files or [])},
        )
    await require_course(session, course_id, user_id)
    await session.rollback()

    items: list[DocumentItem] = []
    rejected: list[BatchRejectedItemDTO] = []
    # Process one file at a time: the shared storage adapter needs one full bytes value.
    for index, file in enumerate(files):
        try:
            item = await upload_pdf(session, gateway, storage, course_id, user_id, file, doc_type)
        except UploadRejected as exc:
            rejected.append(BatchRejectedItemDTO(
                index=index, filename=display_filename(file), code=exc.code, reason=exc.reason,
            ))
        else:
            items.append(item)
            if not item.deduplicated:
                background_tasks.add_task(process_document, item.id, storage, gateway)

    if items:
        return BatchUploadResult(items=items, rejected=rejected)

    codes = {entry.code for entry in rejected}
    code = next((category for category in _FAILURE_STATUS if category in codes), "VALIDATION_ERROR")
    raise AppError(
        code, "Không có tệp nào được nhận. Xem lý do của từng tệp.", status_code=_FAILURE_STATUS.get(code, 422),
        details={"rejected": [entry.model_dump(mode="json", by_alias=True) for entry in rejected]},
    )


@router.post("/documents/{doc_id}/retry", response_model=DocumentItem, status_code=202)
async def retry_document(
    course_id: UUID, doc_id: UUID, user_id: User, session: Session, gateway: Gateway, storage: Storage,
    background_tasks: BackgroundTasks,
) -> DocumentItem:
    await require_course(session, course_id, user_id)
    scope = (Document.id == doc_id, Document.course_id == course_id)
    queued = await session.scalar(
        update(Document).where(*scope, Document.status == "FAILED")
        .values(status="UPLOADED", error_message=None).returning(Document)
    )
    if queued is None:
        if await session.scalar(select(Document.id).where(*scope)) is None:
            raise AppError("NOT_FOUND", "Không tìm thấy tài liệu.", status_code=404)
        raise AppError("VALIDATION_ERROR", "Chỉ có thể thử lại tài liệu xử lý lỗi.", status_code=409)
    item = document_item(queued)
    await session.commit()
    background_tasks.add_task(process_document, item.id, storage, gateway)
    return item


@router.get("/documents", response_model=list[DocumentItem])
async def list_documents(course_id: UUID, user_id: User, session: Session) -> list[DocumentItem]:
    await require_course(session, course_id, user_id)
    query = select(Document).where(Document.course_id == course_id).order_by(Document.created_at.desc(), Document.id)
    return [document_item(row) for row in (await session.scalars(query)).all()]


@router.post("/search", response_model=list[SearchChunkItem])
async def search_documents(
    course_id: UUID, body: SearchRequest, user_id: User, session: Session, gateway: Gateway,
) -> list[SearchChunkItem]:
    await require_course(session, course_id, user_id)
    hits = await search_course(session, gateway, course_id, body.query, body.top_k, user_id=user_id)
    return [SearchChunkItem(
        id=hit.chunk.chunk_id, source_file=hit.chunk.filename, page_number=hit.chunk.page_number,
        section_title=hit.chunk.section_title, snippet=hit.chunk.content[:360],
        rrf_score=hit.chunk.rrf_score, match_source=hit.match_source,
    ) for hit in hits]


@router.get("/graph", response_model=CourseGraphItem)
async def course_graph(course_id: UUID, user_id: User, session: Session) -> CourseGraphItem:
    await require_course(session, course_id, user_id)
    graph, attempts = await read_graph(session, course_id, user_id)
    return CourseGraphItem(
        course_id=course_id, edges=graph.edges,
        nodes=[GraphNodeItem.model_validate({
            **node.model_dump(), "attempts_count": attempts.get(node.id, 0),
            "position": {"x": node.pos_x, "y": node.pos_y},
        }) for node in graph.nodes],
    )


@router.get("/exam-dna", response_model=ExamDnaItem)
async def course_exam_dna(course_id: UUID, user_id: User, session: Session) -> ExamDnaItem:
    await require_course(session, course_id, user_id)
    row = await session.scalar(select(ExamDnaReport).where(ExamDnaReport.course_id == course_id))
    if row is None:
        return ExamDnaItem(course_id=course_id)
    return ExamDnaItem.model_validate({
        **row.summary_json, "course_id": course_id, "analyzed_exams_count": row.analyzed_exams_count,
        "updated_at": row.updated_at.isoformat(),
    })
