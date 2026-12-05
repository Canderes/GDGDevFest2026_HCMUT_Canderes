"""CP1 API checks using temporary SQLite and local file storage."""

from collections.abc import AsyncIterator
from datetime import datetime, timedelta
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from unittest.mock import AsyncMock
from uuid import uuid4

import pymupdf
import pytest
import pytest_asyncio
from core.auth import create_access_token
from core.config import get_settings
from core.contracts import MAX_BATCH_UPLOAD_FILES, MAX_PDF_PAGES, MAX_UPLOAD_FILE_BYTES
from core.dependencies import reset_gateway
from core.storage import LocalStorageAdapter
from core.vertex_gateway import BudgetExceededError, GatewayResponse, UpstreamAIError, VertexGateway
from db.base import Base
from db.models import ConceptEdge, ConceptNode, DocumentChunk
from db.seed import COURSE_CALC_ID, COURSE_DSA_ID, seed_demo_data
from db.session import get_engine, get_session_factory, reset_engine
from httpx import ASGITransport, AsyncClient
from main import create_app
from modules.knowledge.graph import ConceptDraft, CourseGraphSchema, RelationDraft
from modules.knowledge.parsing import extract_chunks
from modules.knowledge.service import KnowledgeService
from PIL import Image
from pymupdf.utils import insert_text, new_page
from sqlalchemy import select

DOCUMENTS_PATH = f"/api/v1/courses/{COURSE_DSA_ID}/documents"
BATCH_PATH = f"{DOCUMENTS_PATH}/batch"


@pytest_asyncio.fixture
async def live_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[AsyncClient]:
    db_path = (tmp_path / "knowledge.db").as_posix()
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_path}")
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path / "uploads"))
    monkeypatch.setenv("MOCK_AI", "true")
    monkeypatch.setenv("ALLOW_DEMO_FALLBACK", "true")
    get_settings.cache_clear()
    reset_gateway()
    await reset_engine()
    try:
        async with get_engine().begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        async with get_session_factory()() as session:
            await seed_demo_data(session)
        transport = ASGITransport(app=create_app())
        async with AsyncClient(transport=transport, base_url="http://test") as http:
            yield http
    finally:
        await reset_engine()
        reset_gateway()
        get_settings.cache_clear()


@pytest.fixture
def client(live_client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> AsyncClient:
    monkeypatch.setattr("modules.knowledge.router.process_document", AsyncMock())
    return live_client


def pdf_bytes(text: str = "CP1 single document", *, pages: int = 1) -> bytes:
    with pymupdf.open() as document:
        # Use the typed functions behind PyMuPDF's dynamically bound page methods.
        page = new_page(document)
        insert_text(page, (72, 72), text)
        for _ in range(pages - 1):
            new_page(document)
        return document.tobytes()


async def test_upload_single_and_list_persisted_document(
    client: AsyncClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    classify = AsyncMock(side_effect=AssertionError("A clear filename must not call AI"))
    monkeypatch.setattr(VertexGateway, "generate_text", classify)
    data = pdf_bytes()
    response = await client.post(
        DOCUMENTS_PATH, data={"doc_type": "auto"}, files={"file": ("Đề cương.pdf", data, "application/pdf")},
    )
    assert response.status_code == 202, response.text
    item = response.json()
    assert item["courseId"] == str(COURSE_DSA_ID)
    assert item["docType"] == item["detectedDocType"] == "curr"
    assert item["status"] == "UPLOADED"
    assert item["pageCount"] == 1
    assert item["sha256Hash"] == sha256(data).hexdigest()
    assert datetime.fromisoformat(item["createdAt"]).utcoffset() == timedelta(0)
    assert item["deduplicated"] is False
    assert item["failedStep"] is None and item["errorMessage"] is None
    assert (tmp_path / "uploads" / str(COURSE_DSA_ID) / item["id"]).read_bytes() == data
    listing = await client.get(DOCUMENTS_PATH)
    assert listing.status_code == 200
    assert listing.json() == [item]
    classify.assert_not_awaited()


async def test_single_duplicate_changed_name_does_not_reclassify(
    client: AsyncClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    classify = AsyncMock(return_value=GatewayResponse(text="exam"))
    monkeypatch.setattr(VertexGateway, "generate_text", classify)
    data = pdf_bytes("Sample assessment")
    first = await client.post(DOCUMENTS_PATH, files={"file": ("doc1.pdf", data, "application/pdf")})
    assert first.status_code == 202, first.text
    item = first.json()
    assert item["docType"] == "exam"
    call = classify.await_args
    assert call is not None
    assert "Sample assessment" in call.args[0]
    assert call.kwargs["max_output_tokens"] == 32
    second = await client.post(DOCUMENTS_PATH, files={"file": ("doc2.pdf", data, "application/pdf")})
    assert second.status_code == 202, second.text
    assert second.json() == {**item, "deduplicated": True}
    classify.assert_awaited_once()
    listing = await client.get(DOCUMENTS_PATH)
    assert listing.json() == [item]
    assert len(list((tmp_path / "uploads" / str(COURSE_DSA_ID)).iterdir())) == 1


async def test_single_invalid_pdf_does_not_store_or_call_ai(
    client: AsyncClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    classify = AsyncMock(side_effect=AssertionError("An invalid PDF must not call AI"))
    monkeypatch.setattr(VertexGateway, "generate_text", classify)
    response = await client.post(
        DOCUMENTS_PATH, files={"file": ("doc1.pdf", b"not a PDF", "application/pdf")},
    )
    assert response.status_code == 422, response.text
    assert response.json()["error"]["details"]["reasonCode"] == "INVALID_PDF"
    assert (await client.get(DOCUMENTS_PATH)).json() == []
    assert not any(path.is_file() for path in (tmp_path / "uploads").rglob("*"))
    classify.assert_not_awaited()


async def test_single_upload_and_list_reject_non_owner(client: AsyncClient, tmp_path: Path) -> None:
    token = create_access_token(uuid4(), "other@example.test")
    headers = {"Authorization": f"Bearer {token}"}
    upload = await client.post(
        DOCUMENTS_PATH, headers=headers, files={"file": ("slides.pdf", pdf_bytes(), "application/pdf")},
    )
    listing = await client.get(DOCUMENTS_PATH, headers=headers)
    assert upload.status_code == listing.status_code == 404
    assert upload.json()["error"]["code"] == listing.json()["error"]["code"] == "NOT_FOUND"
    assert (await client.get(DOCUMENTS_PATH)).json() == []
    assert not any(path.is_file() for path in (tmp_path / "uploads").rglob("*"))


@pytest.mark.parametrize("count", [0, MAX_BATCH_UPLOAD_FILES + 1])
async def test_batch_rejects_whole_request_outside_count_limit(client: AsyncClient, count: int) -> None:
    files = [("files", ("slides.pdf", b"not needed", "application/pdf"))] * count
    response = await client.post(BATCH_PATH, data={"doc_type": "auto"}, files=files)
    assert response.status_code == 400, response.text
    error = response.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert error["details"] == {"maxFiles": MAX_BATCH_UPLOAD_FILES, "received": count}
    assert (await client.get(DOCUMENTS_PATH)).json() == []


async def test_batch_keeps_valid_and_duplicate_files_with_rejected_request_indices(client: AsyncClient) -> None:
    good = pdf_bytes(pages=MAX_PDF_PAGES)
    files = [
        ("files", ("too-large.pdf", b"x" * (MAX_UPLOAD_FILE_BYTES + 1), "application/pdf")),
        ("files", ("slides.pdf", pdf_bytes(pages=MAX_PDF_PAGES + 1), "application/pdf")),
        ("files", ("slides.pdf", good, "application/pdf")),
        ("files", ("renamed.pdf", good, "application/pdf")),
    ]
    response = await client.post(BATCH_PATH, data={"doc_type": "auto"}, files=files)
    assert response.status_code == 202, response.text
    payload = response.json()
    assert [(row["index"], row["filename"], row["code"]) for row in payload["rejected"]] == [
        (0, "too-large.pdf", "FILE_TOO_LARGE"), (1, "slides.pdf", "TOO_MANY_PAGES"),
    ]
    item, duplicate = payload["items"]
    assert item["pageCount"] == MAX_PDF_PAGES and item["status"] == "UPLOADED"
    assert duplicate == {**item, "deduplicated": True}
    assert (await client.get(DOCUMENTS_PATH)).json() == [item]


@pytest.mark.parametrize(("rejection_codes", "status", "error_code"), [
    (("INVALID_PDF",), 422, "VALIDATION_ERROR"),
    (("INVALID_PDF", "BUDGET_EXCEEDED"), 429, "BUDGET_EXCEEDED"),
    (("BUDGET_EXCEEDED", "UPSTREAM_AI_ERROR"), 503, "UPSTREAM_AI_ERROR"),
    (("UPSTREAM_AI_ERROR", "STORAGE_ERROR"), 503, "STORAGE_ERROR"),
])
async def test_batch_all_rejected_uses_contract_precedence(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch,
    rejection_codes: tuple[str, ...], status: int, error_code: str,
) -> None:
    def reject_ai(prompt: str, **_kwargs: object) -> GatewayResponse:
        if "BUDGET_EXCEEDED" in prompt:
            raise BudgetExceededError(5.0, 4.5)
        raise UpstreamAIError("Mock upstream failure", status_code=503)

    monkeypatch.setattr(VertexGateway, "generate_text", AsyncMock(side_effect=reject_ai))
    monkeypatch.setattr(LocalStorageAdapter, "save_bytes", AsyncMock(side_effect=OSError("Mock storage failure")))
    files = [
        ("files", (
            "slides.pdf" if code == "STORAGE_ERROR" else f"doc{i}.pdf",
            b"not a PDF" if code == "INVALID_PDF" else pdf_bytes(code), "application/pdf",
        ))
        for i, code in enumerate(rejection_codes)
    ]
    response = await client.post(BATCH_PATH, files=files)
    assert response.status_code == status, response.text
    error = response.json()["error"]
    assert error["code"] == error_code
    assert [(row["index"], row["code"]) for row in error["details"]["rejected"]] == list(enumerate(rejection_codes))


async def test_pipeline_retries_embedding_from_persisted_parsed_chunks(
    live_client: AsyncClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    parse = AsyncMock(wraps=extract_chunks)
    monkeypatch.setattr("modules.knowledge.pipeline.extract_chunks", parse)
    visual = AsyncMock(return_value=GatewayResponse(text="", mocked=True))
    monkeypatch.setattr(VertexGateway, "generate_multimodal", visual)
    real_embed = VertexGateway.embed_texts

    async def fail_embedding(*_args: object, **_kwargs: object) -> None:
        raise UpstreamAIError("Mock embedding failure", status_code=503)

    monkeypatch.setattr(VertexGateway, "embed_texts", fail_embedding)
    upload = await live_client.post(
        DOCUMENTS_PATH,
        files={"file": (
            "slides.pdf", pdf_bytes("Chapter 1\nBinary search examines a sorted sequence.", pages=2), "application/pdf",
        )},
    )
    assert upload.status_code == 202 and upload.json()["status"] == "UPLOADED"
    document_id = upload.json()["id"]
    failed, = (await live_client.get(DOCUMENTS_PATH)).json()
    assert (failed["status"], failed["failedStep"]) == ("FAILED", "EMBEDDING_CHUNKS")
    monkeypatch.setattr(VertexGateway, "embed_texts", real_embed)
    retry = await live_client.post(f"{DOCUMENTS_PATH}/{document_id}/retry")
    assert retry.status_code == 202, retry.text
    ready, = (await live_client.get(DOCUMENTS_PATH)).json()
    assert (ready["status"], ready["failedStep"], ready["errorMessage"]) == ("READY", None, None)
    parse.assert_awaited_once()
    visual.assert_awaited_once()
    visual_call = visual.await_args
    assert visual_call is not None
    image = visual_call.args[0][1].inline_data
    assert image.mime_type == "image/jpeg"
    with Image.open(BytesIO(image.data)) as jpeg:
        assert max(jpeg.size) <= 1024
    async with get_session_factory()() as session:
        chunks = list((await session.scalars(select(DocumentChunk).order_by(DocumentChunk.page_number))).all())
        assert chunks and all(chunk.embedding is not None and len(chunk.embedding) == 768 for chunk in chunks)
        assert chunks[0].page_number == 1 and "File: slides.pdf" in chunks[0].contextual_prefix
        assert chunks[-1].page_number == 2 and "Trang ảnh" in chunks[-1].content
    assert (await live_client.post(f"{DOCUMENTS_PATH}/{document_id}/retry")).status_code == 409


async def test_hybrid_search_returns_vietnamese_pdf_citations(live_client: AsyncClient) -> None:
    with pymupdf.open() as document:
        page = new_page(document)
        writer = pymupdf.TextWriter(page.rect)
        writer.append((72, 72), "Độ phức tạp Merge Sort là O(n log n) trong trường hợp xấu nhất.", font=pymupdf.Font("cjk"))
        writer.write_text(page)
        data = document.tobytes()
    upload = await live_client.post(DOCUMENTS_PATH, files={"file": ("Sorting.pdf", data, "application/pdf")})
    assert upload.status_code == 202, upload.text
    for query in ("độ phức tạp", "do phuc tap", "O(n log n)"):
        result = await live_client.post(f"/api/v1/courses/{COURSE_DSA_ID}/search", json={"query": query, "topK": 1})
        assert result.status_code == 200, result.text
        hit, = result.json()
        assert hit["sourceFile"] == "Sorting.pdf" and hit["pageNumber"] == 1
        assert "O(n log n)" in hit["snippet"] and hit["matchSource"] == "hybrid"
    other_course = await live_client.post(f"/api/v1/courses/{COURSE_CALC_ID}/search", json={"query": "Merge Sort"})
    assert other_course.status_code == 200 and other_course.json() == []


async def test_graph_merges_sources_and_prerequisite_lookup_stops_at_cycle(
    live_client: AsyncClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    draft = CourseGraphSchema(nodes=[
        ConceptDraft(key="Độ phức tạp", label="Độ phức tạp", summary="Growth", chapter="First", pages=[1, 9]),
        ConceptDraft(key="merge sort", label="Merge Sort", summary="Sorting", chapter="First", pages=[1]),
    ], edges=[
        RelationDraft(source_key="do phuc tap", target_key="merge sort", edge_type="PREREQUISITE"),
        RelationDraft(source_key="merge sort", target_key="do phuc tap", edge_type="PREREQUISITE"),
    ])
    generate = AsyncMock(return_value=GatewayResponse(text="", parsed=draft))
    monkeypatch.setattr(VertexGateway, "generate_text", generate)
    for index in (1, 2):
        response = await live_client.post(DOCUMENTS_PATH, data={"doc_type": "slides"}, files={
            "file": (f"sorting-{index}.pdf", pdf_bytes(f"Merge sort depends on complexity analysis. Part {index}"), "application/pdf"),
        })
        assert response.status_code == 202, response.text
    listing = await live_client.get(DOCUMENTS_PATH)
    assert len(listing.json()) == 2 and all(doc["status"] == "READY" for doc in listing.json()), listing.text
    graph_response = await live_client.get(f"/api/v1/courses/{COURSE_DSA_ID}/graph")
    assert graph_response.status_code == 200, graph_response.text
    graph = graph_response.json()
    complexity, = [node for node in graph["nodes"] if node["conceptKey"] == "do_phuc_tap"]
    sorting, = [node for node in graph["nodes"] if node["conceptKey"] == "merge_sort"]
    assert complexity["sourceCitations"] == [{"file": "sorting-1.pdf", "pages": [1]}, {"file": "sorting-2.pdf", "pages": [1]}]
    assert complexity["attemptsCount"] == 0 and "x" in complexity["position"]
    related = [edge for edge in graph["edges"] if {edge["sourceNodeId"], edge["targetNodeId"]} == {complexity["id"], sorting["id"]}]
    assert len(related) == 1 and related[0]["sourceNodeId"] == complexity["id"]
    async with get_session_factory()() as session:
        a = await session.scalar(select(ConceptNode).where(ConceptNode.course_id == COURSE_DSA_ID, ConceptNode.concept_key == "do_phuc_tap"))
        b = await session.scalar(select(ConceptNode).where(ConceptNode.course_id == COURSE_DSA_ID, ConceptNode.concept_key == "merge_sort"))
        assert a is not None and b is not None
        session.add(ConceptEdge(course_id=COURSE_DSA_ID, source_node_id=b.id, target_node_id=a.id, edge_type="PREREQUISITE"))
        await session.commit()  # Simulate a legacy cycle already present in the DB.
        service = KnowledgeService(session, VertexGateway())
        assert [node.id for node in await service.get_prerequisite_chain(COURSE_DSA_ID, b.id)] == [a.id]
        assert await service.get_exam_dna(COURSE_DSA_ID) is None
