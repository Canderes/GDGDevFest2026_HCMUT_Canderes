"""
Automatic Learning & Exam Progress Journal Service (M0 Shared Utility — $0 AI Deterministic).

Students do NOT manually write journal entries; M0, M1, and M2 invoke these hooks automatically
on key learning milestones:
  - Registration / Onboarding (`onboarding_baseline`)
  - Mock Exam submission (`exam_reflection`, with automatic scoreDelta & weak-topic extraction)
  - Workspace Concept Quiz / Task completion (`study_reflection` / `milestone`)

M2 Agents can also call `get_user_journal_context_summary(...)` to inject compact,
real behavioral context into LLM prompts without needing rigid style tags.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models import LearningJournal


def _as_utc(dt: datetime) -> datetime:
    """Normalize SQLite naive datetimes and Postgres tz-aware datetimes to UTC for safe comparison."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _next_monotonic_timestamp(prev_dt: datetime | None) -> datetime:
    """Guarantee strictly increasing timestamp even on low-resolution OS clocks (e.g. Windows/SQLite)."""
    now = datetime.now(timezone.utc)
    if prev_dt is None:
        return now
    prev_utc = _as_utc(prev_dt)
    if now <= prev_utc:
        return prev_utc + timedelta(microseconds=1)
    return now


def _infer_confidence_from_score(score_10: float) -> int:
    if score_10 >= 9.0:
        return 5
    if score_10 >= 7.5:
        return 4
    if score_10 >= 6.0:
        return 3
    if score_10 >= 4.0:
        return 2
    return 1


async def record_onboarding_journal(
    session: AsyncSession,
    *,
    user_id: UUID,
    major: str,
    academic_year: int,
    target_gpa: float,
    background_summary: str,
) -> LearningJournal:
    """Automatically generate initial baseline journal entry upon registration/onboarding."""
    summary_text = (background_summary or "").strip()
    content = (
        f"Hồ sơ khởi tạo tự động: Sinh viên năm {academic_year} chuyên ngành {major}, "
        f"mục tiêu GPA {target_gpa:.2f}/4.0."
    )
    if summary_text:
        content = f"{content} Bối cảnh & định hướng: {summary_text}"

    entry = LearningJournal(
        user_id=user_id,
        course_id=None,
        mock_exam_id=None,
        entry_type="onboarding_baseline",
        title=f"Khởi tạo hồ sơ học tập — {major}",
        content_md=content,
        confidence_level=3,
        mistake_tags_json=[],
        ai_insight="Hệ thống sẽ tự động cập nhật nhật ký tiến bộ sau mỗi bài quiz, phiên học và lần giải đề.",
    )
    session.add(entry)
    await session.flush()
    return entry


async def record_exam_completion_journal(
    session: AsyncSession,
    *,
    user_id: UUID,
    course_id: UUID | None,
    mock_exam_id: UUID | None,
    exam_title: str,
    score_10: float,
    correct_count: int,
    total_count: int,
    weak_topics: list[str] | None = None,
) -> tuple[LearningJournal, float | None]:
    """
    Automatically record an Exam Progress Journal entry upon mock exam submission ($0 AI).
    Computes exact `score_delta` vs the student's previous attempt in the same course.
    """
    stmt = select(LearningJournal).where(
        LearningJournal.user_id == user_id,
        LearningJournal.entry_type == "exam_reflection",
        LearningJournal.score_snapshot.is_not(None),
    )
    if course_id is not None:
        stmt = stmt.where(LearningJournal.course_id == course_id)
    else:
        stmt = stmt.where(LearningJournal.course_id.is_(None))
    # Shared deterministic ordering rule (matches GET /journals/exam-progress: created_at, id)
    prev_entry = (
        await session.execute(
            stmt.order_by(LearningJournal.created_at.desc(), LearningJournal.id.desc()).limit(1)
        )
    ).scalar_one_or_none()

    normalized_score = round(max(0.0, min(10.0, score_10)), 2)
    score_delta: float | None = None
    if prev_entry is not None and prev_entry.score_snapshot is not None:
        score_delta = round(normalized_score - prev_entry.score_snapshot, 2)

    cleaned_topics = list(dict.fromkeys(t.strip() for t in (weak_topics or []) if t and t.strip()))[:6]

    if score_delta is None:
        trend_sentence = f"Lần ghi nhận đầu tiên đạt {normalized_score:.1f}/10 ({correct_count}/{total_count} câu đúng)."
    elif score_delta > 0:
        trend_sentence = (
            f"Tiến bộ +{score_delta:.1f} điểm so với lần trước "
            f"(đạt {normalized_score:.1f}/10, đúng {correct_count}/{total_count} câu)."
        )
    elif score_delta < 0:
        trend_sentence = (
            f"Giảm {abs(score_delta):.1f} điểm so với lần trước "
            f"(đạt {normalized_score:.1f}/10, đúng {correct_count}/{total_count} câu) — cần ôn kỹ phần bị sai."
        )
    else:
        trend_sentence = f"Giữ vững mức {normalized_score:.1f}/10 ({correct_count}/{total_count} câu đúng)."

    if cleaned_topics:
        focus_sentence = f"Chủ đề cần củng cố tiếp theo: {', '.join(cleaned_topics)}."
    else:
        focus_sentence = "Không phát hiện lỗ hổng kiến thức nổi bật trong đề này."

    ts = _next_monotonic_timestamp(prev_entry.created_at if prev_entry is not None else None)
    entry = LearningJournal(
        user_id=user_id,
        course_id=course_id,
        mock_exam_id=mock_exam_id,
        entry_type="exam_reflection",
        title=f"Kết quả giải đề: {exam_title.strip()[:80]}",
        content_md=f"{trend_sentence} {focus_sentence}",
        score_snapshot=normalized_score,
        confidence_level=_infer_confidence_from_score(normalized_score),
        mistake_tags_json=cleaned_topics,
        ai_insight=focus_sentence,
        created_at=ts,
        updated_at=ts,
    )
    session.add(entry)
    await session.flush()
    return entry, score_delta


async def record_study_milestone_journal(
    session: AsyncSession,
    *,
    user_id: UUID,
    course_id: UUID | None,
    title: str,
    summary: str,
    entry_type: str = "study_reflection",
    score_snapshot: float | None = None,
    weak_topics: list[str] | None = None,
) -> LearningJournal:
    """Automatically record Workspace quiz or study task completion into learning_journals."""
    entry = LearningJournal(
        user_id=user_id,
        course_id=course_id,
        mock_exam_id=None,
        entry_type=entry_type if entry_type in ("study_reflection", "milestone") else "study_reflection",
        title=title.strip()[:120],
        content_md=summary.strip(),
        score_snapshot=score_snapshot,
        confidence_level=_infer_confidence_from_score(score_snapshot) if score_snapshot is not None else 4,
        mistake_tags_json=list(dict.fromkeys(t.strip() for t in (weak_topics or []) if t and t.strip()))[:5],
    )
    session.add(entry)
    await session.flush()
    return entry


async def get_user_journal_context_summary(
    session: AsyncSession,
    *,
    user_id: UUID,
    course_id: UUID | None = None,
    limit: int = 5,
) -> str:
    """
    Build a compact (< 600 chars) behavioral context summary from recent auto-journals
    for M2 Agents & Lesson Generator to personalize responses without style tags.
    """
    stmt = select(LearningJournal).where(LearningJournal.user_id == user_id)
    if course_id is not None:
        stmt = stmt.where((LearningJournal.course_id == course_id) | (LearningJournal.course_id.is_(None)))
    rows = (
        await session.execute(
            stmt.order_by(LearningJournal.created_at.desc(), LearningJournal.id.desc()).limit(limit)
        )
    ).scalars().all()
    if not rows:
        return "Chưa có lịch sử nhật ký học tập."

    lines: list[str] = []
    for r in rows:
        score_part = f" [{r.score_snapshot:.1f}/10]" if r.score_snapshot is not None else ""
        tags_part = f" (Cần ôn: {', '.join(r.mistake_tags_json)})" if r.mistake_tags_json else ""
        lines.append(f"- [{r.entry_type}]{score_part} {r.title}: {r.content_md[:140]}{tags_part}")
    return "\n".join(lines)
