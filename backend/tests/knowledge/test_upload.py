"""CP1 API checks using temporary SQLite and local file storage."""

import asyncio
import json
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
from db.models import ConceptEdge, ConceptNode, Course, DocumentChunk
from db.seed import COURSE_CALC_ID, COURSE_DSA_ID, seed_demo_data
from db.session import get_engine, get_session_factory, reset_engine
from httpx import ASGITransport, AsyncClient
from main import create_app
from modules.knowledge.exam_dna import ExamDnaSchema, ExamQuestion, _mock_questions
from modules.knowledge.graph import ConceptDraft, CourseGraphSchema, RelationDraft
from modules.knowledge.parsing import extract_chunks
from modules.knowledge.pipeline import process_document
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


async def test_concurrent_upload_only_starts_one_pipeline(
    live_client: AsyncClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def mock_generation(*_args: object, **kwargs: object) -> GatewayResponse:
        if kwargs.get("max_output_tokens") == 32:
            await asyncio.sleep(0.05)  # Let the other request overlap first-touch classification.
        return GatewayResponse(text="", mocked=True)

    generate = AsyncMock(side_effect=mock_generation)
    process = AsyncMock(wraps=process_document)
    monkeypatch.setattr(VertexGateway, "generate_text", generate)
    monkeypatch.setattr("modules.knowledge.router.process_document", process)
    data = pdf_bytes("AVL tree rotations preserve the in-order traversal of a search tree.")
    responses = await asyncio.gather(*[
        live_client.post(DOCUMENTS_PATH, files={"file": (name, data, "application/pdf")})
        for name in ("doc1.pdf", "doc2.pdf")
    ])
    assert [response.status_code for response in responses] == [202, 202]
    a, b = [response.json() for response in responses]
    assert a["id"] == b["id"] and a["deduplicated"] != b["deduplicated"]
    process.assert_awaited_once()
    assert sum(call.kwargs.get("max_output_tokens") == 32 for call in generate.await_args_list) == 1
    listing = await live_client.get(DOCUMENTS_PATH)
    row, = listing.json()
    assert row["id"] == a["id"] and row["status"] == "READY"
    assert list((tmp_path / "uploads" / str(COURSE_DSA_ID)).iterdir()) == [
        tmp_path / "uploads" / str(COURSE_DSA_ID) / row["id"],
    ]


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


async def test_exam_dna_backfills_and_merges_report(live_client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    course_id = uuid4()
    async with get_session_factory()() as session:
        seed = await session.get(Course, COURSE_DSA_ID)
        assert seed is not None
        session.add(Course(id=course_id, user_id=seed.user_id, code="TEST-DNA", title="Exam DNA test"))
        await session.commit()
    path = f"/api/v1/courses/{course_id}"
    generate = AsyncMock(return_value=GatewayResponse(text="", mocked=True))
    monkeypatch.setattr(VertexGateway, "generate_text", generate)

    async def upload(filename: str, kind: str, pdf: bytes) -> None:
        response = await live_client.post(f"{path}/documents", data={"doc_type": kind}, files={
            "file": (filename, pdf, "application/pdf"),
        })
        assert response.status_code == 202, response.text

    first = pdf_bytes("Problem 1: Explain Merge Sort.\nQuestion 2: Implement Merge Sort for a small array.")
    await upload("first-exam.pdf", "exam", first)
    assert (await live_client.get(f"{path}/documents")).json()[0]["status"] == "READY"
    empty = (await live_client.get(f"{path}/exam-dna")).json()
    assert empty["analyzedExamsCount"] == 0 and empty["chapterWeights"] == []
    generate.assert_not_awaited()

    await upload("notes.pdf", "slides", pdf_bytes(
        "Merge Sort\nA divide and conquer sorting algorithm with a stable merge."
    ))
    backfill = (await live_client.get(f"{path}/exam-dna")).json()
    assert backfill["analyzedExamsCount"] == 1 and backfill["chapterWeights"][0]["weightPercent"] == 100
    assert backfill["bloomDistribution"] == {"remember": 0, "understand": 50, "apply": 50, "analyze": 0}
    assert datetime.fromisoformat(backfill["updatedAt"])

    await upload("second-exam.pdf", "exam", pdf_bytes("Question 1: Analyze an unrelated algorithm in detail."))
    report_response = await live_client.get(f"{path}/exam-dna")
    assert report_response.status_code == 200, report_response.text
    report = report_response.json()
    assert set(report) == {
        "courseId", "analyzedExamsCount", "updatedAt", "chapterWeights", "bloomDistribution", "strategicAdvice",
    }
    assert report["analyzedExamsCount"] == 2
    assert report["chapterWeights"][0]["topConceptKeys"] == ["merge_sort"]
    assert sum(chapter["weightPercent"] for chapter in report["chapterWeights"]) == 100
    node, = (await live_client.get(f"{path}/graph")).json()["nodes"]
    assert node["examWeight"] == pytest.approx(2 / 3) and node["isExamHotspot"] is True
    async with get_session_factory()() as session:
        service_report = await KnowledgeService(session, VertexGateway()).get_exam_dna(course_id)
        assert service_report is not None and service_report.analyzed_exams_count == 2
        assert service_report.summary["chapterWeights"] == report["chapterWeights"]
        assert "_examAnalyses" not in service_report.summary

    await upload("duplicate.pdf", "exam", first)
    assert generate.await_count == 3  # One graph call, two exam calls; duplicate has no call.
    assert (await live_client.get(f"{path}/exam-dna")).json() == report
    assert (await live_client.get(f"/api/v1/courses/{COURSE_DSA_ID}/exam-dna")).json()["analyzedExamsCount"] == 0
    headers = {"Authorization": f"Bearer {create_access_token(uuid4(), 'other@example.test')}"}
    assert (await live_client.get(f"{path}/exam-dna", headers=headers)).status_code == 404


async def test_exam_dna_retries_and_validates_structured_questions(live_client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    parse = AsyncMock(wraps=extract_chunks)
    monkeypatch.setattr("modules.knowledge.pipeline.extract_chunks", parse)
    draft = ExamDnaSchema(questions=[
        ExamQuestion(page=1, question_ref="Problem 1", concept_keys=["avl_rotations", "outside_course"], question_type="Tự luận", bloom="apply"),
        ExamQuestion(page=1, question_ref="1", concept_keys=["avl_rotations"], question_type="Tự luận", bloom="understand"),
        ExamQuestion(page=99, question_ref="2", concept_keys=["bst_fundamentals"], question_type="Tự luận", bloom="remember"),
    ])
    generate = AsyncMock(side_effect=[UpstreamAIError("Simulated failure", status_code=503), GatewayResponse(text="", parsed=draft)])
    monkeypatch.setattr(VertexGateway, "generate_text", generate)
    upload = await live_client.post(DOCUMENTS_PATH, data={"doc_type": "exam"}, files={
        "file": ("exam.pdf", pdf_bytes("Question 1: Compute the AVL rotations and show your work."), "application/pdf"),
    })
    assert upload.status_code == 202, upload.text
    failed, = (await live_client.get(DOCUMENTS_PATH)).json()
    assert (failed["status"], failed["failedStep"]) == ("FAILED", "EXTRACTING_GRAPH")
    path = f"/api/v1/courses/{COURSE_DSA_ID}"
    assert (await live_client.get(f"{path}/exam-dna")).json()["analyzedExamsCount"] == 0
    retry = await live_client.post(f"{DOCUMENTS_PATH}/{upload.json()['id']}/retry")
    assert retry.status_code == 202, retry.text
    assert (await live_client.get(DOCUMENTS_PATH)).json()[0]["status"] == "READY"
    report = (await live_client.get(f"{path}/exam-dna")).json()
    assert report["analyzedExamsCount"] == 1
    assert report["bloomDistribution"] == {"remember": 0, "understand": 0, "apply": 100, "analyze": 0}
    assert report["chapterWeights"][0]["topConceptKeys"] == ["avl_rotations"]
    nodes = {node["conceptKey"]: node for node in (await live_client.get(f"{path}/graph")).json()["nodes"]}
    assert nodes["avl_rotations"]["examWeight"] == 1 and nodes["avl_rotations"]["isExamHotspot"] is True
    assert nodes["bst_fundamentals"]["examWeight"] == 0 and nodes["bst_fundamentals"]["isExamHotspot"] is False
    parse.assert_awaited_once()
    assert generate.await_count == 2
    assert all(call.kwargs["response_schema"] is ExamDnaSchema for call in generate.await_args_list)


def test_exam_dna_mock_does_not_match_page_numbers_as_concepts() -> None:
    draft = _mock_questions([(3, "Problem 1. [2 points] Explain Merge Sort.")], [
        ("2", "2", "Page header"), ("merge_sort", "Merge Sort", "Sorting"),
    ])
    question, = draft.questions
    assert (question.page, question.question_ref, question.concept_keys) == (3, "1", ["merge_sort"])


async def test_m2_consumes_ingested_sources_and_exam_dna(live_client: AsyncClient) -> None:
    filename = "sample-midterm.pdf"
    uploaded = await live_client.post(DOCUMENTS_PATH, data={"doc_type": "exam"}, files={
        "file": (filename, pdf_bytes("Question 1: Explain AVL rotations for an imbalanced AVL tree."), "application/pdf"),
    })
    assert uploaded.status_code == 202, uploaded.text
    path = f"/api/v1/courses/{COURSE_DSA_ID}"
    chat = await live_client.post(f"{path}/chat/stream", json={"message": "AVL rotations", "channel": "agent_orb"})
    assert chat.status_code == 200, chat.text
    events = [json.loads(line.removeprefix("data: ")) for line in chat.text.splitlines() if line.startswith("data: ")]
    assert any(
        citation["file"] == filename and citation["page"] == 1
        for event in events if event["type"] == "citation" for citation in event["items"]
    )
    exam = await live_client.post(f"{path}/mock-exams/generate", json={
        "period": "midterm", "difficulty": "sample_match", "questionCount": 6, "followSampleExam": True,
    })
    assert exam.status_code == 201, exam.text
    assert exam.json()["basedOnSample"] is True and exam.json()["sampleSource"] == "Exam DNA (1 đề mẫu)"
