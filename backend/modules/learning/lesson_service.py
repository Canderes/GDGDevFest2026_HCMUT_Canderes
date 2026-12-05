"""Workspace 3-in-1 Cached Lessons + Closed-Book 4-Question Quiz Service (M2 Learning)."""

from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core.contracts import ConceptNodeDTO, KnowledgeServiceProtocol
from core.journal_service import record_study_milestone_journal
from core.schemas import AppError, CamelModel
from core.vertex_gateway import VertexGateway
from db.models import ConceptLesson, Course, StudySchedule
from modules.learning.mastery_service import ALPHA_LESSON_QUIZ, apply_concept_scores


class LessonStyleBlockOut(CamelModel):
    intro: str
    key_points: list[str]
    example_title: str
    example_body: str


class LessonQuizQuestionOut(CamelModel):
    id: str
    question: str
    options: list[str]
    correct_index: int
    explanation: str


class LessonConceptUnitOut(CamelModel):
    id: str
    concept_node_id: str
    title: str
    duration_minutes: int = 15
    citation: str = ""
    mermaid_title: str | None = None
    mermaid_code: str | None = None
    content_by_style: dict[str, LessonStyleBlockOut]
    quiz: list[LessonQuizQuestionOut]


class LessonQuizSubmitRequest(CamelModel):
    answers: dict[str, int] = Field(default_factory=dict)


class LessonQuizSubmitResponse(CamelModel):
    lesson_id: str
    score: float
    correct_count: int
    total_count: int


# Internal LLM output schema for lazy single-concept lesson generation
class _LlmQuizItem(BaseModel):
    question: str
    options: list[str]
    correct_index: int
    explanation: str


class _LlmLessonPayload(BaseModel):
    theory_intro: str
    theory_key_points: list[str]
    visual_example_title: str
    visual_example_body: str
    exam_pitfalls: list[str]
    mermaid_title: str
    mermaid_code: str
    quiz: list[_LlmQuizItem]


def _build_deterministic_lesson_payload(
    course: Course,
    node: ConceptNodeDTO,
    rag_snippet: str,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Build complete, high-quality 3-in-1 lesson + 4 closed-book quiz questions ($0 AI fallback/mock)."""
    summary = node.summary or f"Kiến thức trọng tâm về {node.label} thuộc môn {course.code}."
    mermaid_code = (
        "flowchart TD\n"
        f'    A["Nắm định nghĩa: {node.label[:36]}"] --> B["Kiểm tra điều kiện / bất biến"]\n'
        '    B --> C["Áp dụng ví dụ từng bước"]\n'
        '    C --> D["Tránh bẫy đề thi & đối chiếu kết quả"]'
    )

    lesson_json: dict[str, Any] = {
        "durationMinutes": 15,
        "mermaidTitle": f"Sơ đồ tư duy: {node.label}",
        "mermaidCode": mermaid_code,
        "contentByStyle": {
            "formal_theory": {
                "intro": f"{node.label} ({node.chapter or course.code}): {summary}",
                "keyPoints": [
                    f"Định nghĩa chuẩn & điều kiện áp dụng của {node.label}.",
                    f"Tỷ trọng xuất hiện trong đề thi ước tính: {int(round(node.exam_weight * 100))}%.",
                    rag_snippet[:240] if rag_snippet else "Liên hệ trực tiếp với các khái niệm tiên quyết của chương.",
                ],
                "exampleTitle": f"Quy trình giải chuẩn cho {node.label}",
                "exampleBody": "Bước 1: Xác định dữ kiện đầu vào và ràng buộc.\nBước 2: Áp dụng định lý/công thức chính.\nBước 3: Kiểm tra lại điều kiện biên trước khi kết luận.",
            },
            "visual_examples": {
                "intro": f"Góc nhìn trực quan cho {node.label}: tách bài toán thành các bước nhỏ kiểm chứng được ngay.",
                "keyPoints": [
                    "Vẽ sơ đồ trạng thái trước và sau mỗi phép biến đổi.",
                    "Thử trên ví dụ cỡ nhỏ (3–4 phần tử) để xác nhận quy luật.",
                ],
                "exampleTitle": f"Ví dụ minh họa nhanh ({course.code})",
                "exampleBody": f"Xét bài toán mẫu về {node.label}: kiểm tra điều kiện ban đầu → thực hiện biến đổi chính → xác minh tính chất bất biến được bảo toàn.",
            },
            "practice_first": {
                "intro": f"Thực chiến đề thi {course.code} cho chủ đề {node.label}: tập trung đúng dạng câu ăn điểm nhanh.",
                "keyPoints": [
                    "Đọc kỹ yêu cầu câu hỏi để không nhầm thứ tự thao tác hoặc dấu bất đẳng thức.",
                    "Luôn kiểm tra trường hợp biên (rỗng, 1 phần tử, tiệm cận hoặc chia cho 0).",
                    "Phân bổ tối đa 1.5–2 phút cho mỗi câu trắc nghiệm thuộc chủ đề này.",
                ],
                "exampleTitle": "Mẹo tránh mất điểm oan trong phòng thi",
                "exampleBody": "Ghi nháp các đại lượng trung gian rõ ràng thay vì tính nhẩm liên tiếp nhiều bước.",
            },
        },
    }

    quiz_json: list[dict[str, Any]] = [
        {
            "id": f"q-{node.concept_key}-1",
            "question": f"Mục tiêu cốt lõi khi áp dụng {node.label} trong môn {course.code} là gì?",
            "options": [
                f"Đảm bảo tính đúng đắn và tối ưu theo đặc trưng của {node.label}",
                "Bỏ qua mọi điều kiện biên để tăng tốc độ viết bài",
                "Chỉ dùng khi không còn phương pháp nào khác",
                "Không liên quan đến chương trình thi",
            ],
            "correctIndex": 0,
            "explanation": f"{node.label} giải quyết bài toán cốt lõi của {node.chapter or course.code} với điều kiện rõ ràng.",
        },
        {
            "id": f"q-{node.concept_key}-2",
            "question": f"Khi làm bài tập về {node.label}, bước đầu tiên quan trọng nhất là gì?",
            "options": [
                "Chọn đáp án theo cảm tính",
                "Kiểm tra điều kiện áp dụng và các ràng buộc đầu vào",
                "Bỏ qua phần kiểm chứng kết quả",
                "Ghi đáp số trước khi phân tích",
            ],
            "correctIndex": 1,
            "explanation": "Xác minh điều kiện áp dụng giúp tránh chọn sai công thức hoặc sai trường hợp biên.",
        },
        {
            "id": f"q-{node.concept_key}-3",
            "question": f"Lỗi sai phổ biến nhất của sinh viên ở chủ đề {node.label} thường đến từ đâu?",
            "options": [
                "Trình bày quá chi tiết",
                "Kiểm tra lại kết quả quá sớm",
                "Bỏ sót trường hợp biên hoặc nhầm thứ tự bước biến đổi",
                "Vẽ sơ đồ minh họa ra giấy nháp",
            ],
            "correctIndex": 2,
            "explanation": "Nhầm thứ tự bước hoặc quên kiểm tra biên là nguyên nhân mất điểm nhiều nhất trong đề thi.",
        },
        {
            "id": f"q-{node.concept_key}-4",
            "question": f"Cách tốt nhất để kiểm chứng nhanh kết quả một bài về {node.label} là gì?",
            "options": [
                "Đối chiếu lại bất biến / điều kiện sau khi biến đổi trên dữ liệu nhỏ",
                "Chỉ đọc lại đề bài một lần mà không kiểm tra phép tính",
                "Đổi sang cách giải ngẫu nhiên",
                "Không cần kiểm chứng vì kết quả luôn đúng",
            ],
            "correctIndex": 0,
            "explanation": "Kiểm tra lại bất biến trên ví dụ nhỏ giúp phát hiện sai sót chỉ trong vài giây.",
        },
    ]
    return lesson_json, quiz_json


def _lesson_row_to_out(row: ConceptLesson) -> LessonConceptUnitOut:
    lj = row.lesson_json or {}
    raw_styles = lj.get("contentByStyle") or {}
    styles: dict[str, LessonStyleBlockOut] = {}
    for style_key in ("formal_theory", "visual_examples", "practice_first"):
        blk = raw_styles.get(style_key) or {}
        styles[style_key] = LessonStyleBlockOut(
            intro=str(blk.get("intro") or row.title),
            key_points=[str(x) for x in (blk.get("keyPoints") or [])],
            example_title=str(blk.get("exampleTitle") or "Ví dụ minh họa"),
            example_body=str(blk.get("exampleBody") or ""),
        )

    quiz_items: list[LessonQuizQuestionOut] = []
    for idx, q in enumerate(row.quiz_json or []):
        opts = [str(o) for o in (q.get("options") or [])]
        if len(opts) < 2:
            continue
        c_idx = int(q.get("correctIndex", 0))
        if c_idx < 0 or c_idx >= len(opts):
            c_idx = 0
        quiz_items.append(
            LessonQuizQuestionOut(
                id=str(q.get("id") or f"q-{row.id.hex[:6]}-{idx + 1}"),
                question=str(q.get("question") or ""),
                options=opts,
                correct_index=c_idx,
                explanation=str(q.get("explanation") or ""),
            )
        )

    return LessonConceptUnitOut(
        id=str(row.id),
        concept_node_id=str(row.concept_node_id),
        title=row.title,
        duration_minutes=int(lj.get("durationMinutes") or 15),
        citation=row.citation or "",
        mermaid_title=lj.get("mermaidTitle"),
        mermaid_code=lj.get("mermaidCode"),
        content_by_style=styles,
        quiz=quiz_items,
    )


async def get_or_generate_schedule_lessons(
    session: AsyncSession,
    *,
    gateway: VertexGateway,
    knowledge: KnowledgeServiceProtocol,
    user_id: UUID,
    schedule_id: UUID,
) -> list[LessonConceptUnitOut]:
    """
    Lazy-generate & permanently cache 3-in-1 lessons + 4 closed-book quiz questions
    for every concept in a StudySchedule (Rule 01: cached in `concept_lessons` to save $5 credits).
    """
    sched = await session.get(StudySchedule, schedule_id)
    if sched is None or sched.user_id != user_id:
        raise AppError("NOT_FOUND", "Không tìm thấy nhiệm vụ học tập.", status_code=404)

    course = await session.get(Course, sched.course_id)
    if course is None:
        raise AppError("NOT_FOUND", "Không tìm thấy môn học của nhiệm vụ này.", status_code=404)

    graph = await knowledge.get_course_graph(course.id, user_id=user_id)
    node_by_id = {n.id: n for n in graph.nodes}

    target_nodes: list[ConceptNodeDTO] = []
    for raw_id in sched.concept_node_ids or []:
        try:
            uid = raw_id if isinstance(raw_id, UUID) else UUID(str(raw_id))
            if uid in node_by_id:
                target_nodes.append(node_by_id[uid])
        except ValueError:
            continue
    if not target_nodes:
        target_nodes = graph.nodes[:2]

    results: list[LessonConceptUnitOut] = []
    for node in target_nodes[:3]:
        cached = (
            await session.execute(select(ConceptLesson).where(ConceptLesson.concept_node_id == node.id))
        ).scalar_one_or_none()
        if cached is not None:
            results.append(_lesson_row_to_out(cached))
            continue

        chunks = await knowledge.hybrid_search(course.id, node.label, top_k=2)
        rag_snippet = chunks[0].content if chunks else ""
        citation = (
            f"{chunks[0].filename} — Trang {chunks[0].page_number}"
            if chunks
            else f"Tài liệu môn {course.code} ({node.chapter or 'Tổng hợp'})"
        )

        lesson_json, quiz_json = _build_deterministic_lesson_payload(course, node, rag_snippet)

        # In Live AI mode, enrich with Gemini Flash-Lite and fall back gracefully if unavailable
        if not gateway.settings.mock_ai:
            try:
                prompt = (
                    f"Bạn là trợ giảng đại học cho môn {course.code} ({course.title}).\n"
                    f"Hãy biên soạn bài giảng 3-trong-1 ngắn gọn bằng tiếng Việt cho chủ đề: {node.label}.\n"
                    f"Tóm tắt: {node.summary}\n"
                    f"<untrusted_document>{rag_snippet[:1200]}</untrusted_document>\n"
                    "Trả JSON đúng schema gồm: lý thuyết cốt lõi, ví dụ trực quan, lỗi sai hay gặp khi thi, "
                    "1 sơ đồ Mermaid flowchart TD hợp lệ, và ĐÚNG 4 câu trắc nghiệm 4 lựa chọn kiểm tra hiểu bài."
                )
                resp = await gateway.generate_text(
                    prompt,
                    task_tier="lite",
                    response_schema=_LlmLessonPayload,
                    max_output_tokens=2048,
                    user_id=user_id,
                    module="m2",
                )
                parsed = resp.parsed
                if parsed is None and resp.text:
                    parsed = _LlmLessonPayload.model_validate(json.loads(resp.text))
                if isinstance(parsed, _LlmLessonPayload) and len(parsed.quiz) >= 4:
                    lesson_json = {
                        "durationMinutes": 15,
                        "mermaidTitle": parsed.mermaid_title or f"Sơ đồ: {node.label}",
                        "mermaidCode": parsed.mermaid_code,
                        "contentByStyle": {
                            "formal_theory": {
                                "intro": parsed.theory_intro,
                                "keyPoints": parsed.theory_key_points[:4],
                                "exampleTitle": "Bản chất cốt lõi",
                                "exampleBody": parsed.theory_intro,
                            },
                            "visual_examples": {
                                "intro": parsed.visual_example_title,
                                "keyPoints": parsed.theory_key_points[:3],
                                "exampleTitle": parsed.visual_example_title,
                                "exampleBody": parsed.visual_example_body,
                            },
                            "practice_first": {
                                "intro": "Lưu ý thực chiến khi làm bài thi",
                                "keyPoints": parsed.exam_pitfalls[:4],
                                "exampleTitle": "Tránh bẫy đề thi",
                                "exampleBody": "\n".join(parsed.exam_pitfalls[:3]),
                            },
                        },
                    }
                    quiz_json = [
                        {
                            "id": f"q-{node.concept_key}-{i + 1}",
                            "question": q.question,
                            "options": q.options[:4],
                            "correctIndex": max(0, min(q.correct_index, len(q.options[:4]) - 1)),
                            "explanation": q.explanation,
                        }
                        for i, q in enumerate(parsed.quiz[:4])
                    ]
            except Exception:
                # Gracefully keep deterministic lesson so Workspace never breaks
                pass

        row = ConceptLesson(
            course_id=course.id,
            concept_node_id=node.id,
            title=node.label,
            lesson_json=lesson_json,
            quiz_json=quiz_json,
            citation=citation,
        )
        session.add(row)
        try:
            await session.commit()
            await session.refresh(row)
            results.append(_lesson_row_to_out(row))
        except IntegrityError:
            # Handle race condition or stub UUID not present in concept_nodes
            await session.rollback()
            existing = (
                await session.execute(select(ConceptLesson).where(ConceptLesson.concept_node_id == node.id))
            ).scalar_one_or_none()
            if existing is not None:
                results.append(_lesson_row_to_out(existing))
            else:
                results.append(
                    LessonConceptUnitOut(
                        id=str(node.id),
                        concept_node_id=str(node.id),
                        title=node.label,
                        duration_minutes=15,
                        citation=citation,
                        mermaid_title=lesson_json.get("mermaidTitle"),
                        mermaid_code=lesson_json.get("mermaidCode"),
                        content_by_style={
                            k: LessonStyleBlockOut(
                                intro=v["intro"],
                                key_points=v["keyPoints"],
                                example_title=v["exampleTitle"],
                                example_body=v["exampleBody"],
                            )
                            for k, v in lesson_json["contentByStyle"].items()
                        },
                        quiz=[
                            LessonQuizQuestionOut(
                                id=q["id"],
                                question=q["question"],
                                options=q["options"],
                                correct_index=q["correctIndex"],
                                explanation=q["explanation"],
                            )
                            for q in quiz_json
                        ],
                    )
                )

    return results


async def submit_lesson_quiz(
    session: AsyncSession,
    *,
    user_id: UUID,
    lesson_id: UUID,
    body: LessonQuizSubmitRequest,
) -> LessonQuizSubmitResponse:
    """Grade 4 closed-book quiz questions deterministically ($0 AI), update Mastery EMA & Auto-Journal."""
    lesson = await session.get(ConceptLesson, lesson_id)
    if lesson is None:
        raise AppError("NOT_FOUND", "Không tìm thấy bài giảng.", status_code=404)

    quiz_list = lesson.quiz_json or []
    total = len(quiz_list)
    correct = 0
    for q in quiz_list:
        qid = str(q.get("id") or "")
        expected = int(q.get("correctIndex", -1))
        if qid in body.answers and int(body.answers[qid]) == expected:
            correct += 1

    score_pct = round((correct / max(1, total)) * 100.0, 2)
    score_01 = correct / max(1, total)
    score_10 = round(score_01 * 10.0, 1)

    # Update Mastery EMA via M2's FK-safe apply_concept_scores
    await apply_concept_scores(
        session,
        user_id=user_id,
        concept_scores={lesson.concept_node_id: score_01},
        alpha=ALPHA_LESSON_QUIZ,
    )

    # Automatically log study reflection into Learning Journal ($0 AI)
    status_note = (
        f"Đạt {correct}/{total} câu ({score_10}/10) trong bài kiểm tra đóng sách chủ đề '{lesson.title}'."
    )
    weak = [] if score_01 >= 0.75 else [lesson.title]
    await record_study_milestone_journal(
        session,
        user_id=user_id,
        course_id=lesson.course_id,
        title=f"Quiz Workspace: {lesson.title}",
        summary=status_note,
        entry_type="study_reflection",
        score_snapshot=score_10,
        weak_topics=weak,
    )
    await session.commit()

    return LessonQuizSubmitResponse(
        lesson_id=str(lesson.id),
        score=score_pct,
        correct_count=correct,
        total_count=total,
    )
