"""Deterministic Study Planner ($0 AI): Priority Formula + Prerequisite Backtracking + Schedule CRUD."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Literal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.contracts import KnowledgeServiceProtocol
from core.journal_service import record_study_milestone_journal
from core.schemas import AppError, CamelModel
from db.models import ConceptNode, Course, StudySchedule, UserConceptMastery


class PriorityBreakdownOut(CamelModel):
    exam_weight: float
    mastery_gap: float
    urgency: float


class ScheduleItemOut(CamelModel):
    id: str
    course_id: str
    concept_node_ids: list[str]
    concept_labels: list[str]
    title: str
    scheduled_date: str
    duration_minutes: int
    priority_score: float
    priority_breakdown: PriorityBreakdownOut
    status: Literal["PLANNED", "IN_PROGRESS", "DONE", "SKIPPED"]
    proposal_id: str | None = None


class ScheduleStatusUpdateRequest(CamelModel):
    status: Literal["PLANNED", "IN_PROGRESS", "DONE", "SKIPPED"]


def compute_urgency_factor(exam_date: date | None, today: date | None = None) -> float:
    """Deterministic urgency multiplier based on days remaining until exam."""
    ref = today or date.today()
    if exam_date is None:
        return 1.0
    days_left = max(1, (exam_date - ref).days)
    return round(min(3.0, max(0.5, 14.0 / days_left)), 2)


def compute_priority_score(exam_weight: float, mastery: float, urgency: float) -> float:
    """Rule 04 Priority Formula: max(exam_weight, 0.2) * (1 - mastery) * urgency."""
    effective_weight = max(0.2, min(1.0, float(exam_weight)))
    mastery_gap = max(0.0, min(1.0, 1.0 - float(mastery)))
    return round(effective_weight * mastery_gap * urgency, 3)


def _normalize_uuid_list(raw: list[Any] | None) -> list[str]:
    return [str(item) for item in (raw or []) if item]


async def _schedule_to_out(
    session: AsyncSession,
    row: StudySchedule,
    course_map: dict[UUID, Course],
    node_label_map: dict[str, ConceptNode],
    mastery_map: dict[UUID, float],
) -> ScheduleItemOut:
    node_ids = _normalize_uuid_list(row.concept_node_ids)
    labels: list[str] = []
    exam_weights: list[float] = []
    masteries: list[float] = []

    for nid in node_ids:
        node = node_label_map.get(nid)
        if node is not None:
            labels.append(node.label)
            exam_weights.append(float(node.exam_weight))
            masteries.append(mastery_map.get(node.id, 0.4))

    course = course_map.get(row.course_id)
    urgency = compute_urgency_factor(course.exam_date if course else None)
    avg_weight = round(sum(exam_weights) / len(exam_weights), 2) if exam_weights else 0.3
    avg_gap = round(1.0 - (sum(masteries) / len(masteries)), 2) if masteries else 0.55

    return ScheduleItemOut(
        id=str(row.id),
        course_id=str(row.course_id),
        concept_node_ids=node_ids,
        concept_labels=labels or [row.title],
        title=row.title,
        scheduled_date=row.scheduled_date.isoformat(),
        duration_minutes=row.duration_minutes,
        priority_score=round(float(row.priority_score), 3),
        priority_breakdown=PriorityBreakdownOut(
            exam_weight=avg_weight,
            mastery_gap=avg_gap,
            urgency=urgency,
        ),
        status=row.status,  # type: ignore[arg-type]
        proposal_id=row.proposal_id,
    )


async def list_schedules(
    session: AsyncSession,
    *,
    user_id: UUID,
    course_id: UUID | None = None,
) -> list[ScheduleItemOut]:
    stmt = select(StudySchedule).where(StudySchedule.user_id == user_id)
    if course_id is not None:
        stmt = stmt.where(StudySchedule.course_id == course_id)
    rows = (
        await session.execute(
            stmt.order_by(StudySchedule.scheduled_date.asc(), StudySchedule.priority_score.desc())
        )
    ).scalars().all()
    if not rows:
        return []

    course_ids = {r.course_id for r in rows}
    courses = (await session.execute(select(Course).where(Course.id.in_(course_ids)))).scalars().all()
    course_map = {c.id: c for c in courses}

    nodes = (await session.execute(select(ConceptNode).where(ConceptNode.course_id.in_(course_ids)))).scalars().all()
    node_map = {str(n.id): n for n in nodes}

    masteries = (
        await session.execute(select(UserConceptMastery).where(UserConceptMastery.user_id == user_id))
    ).scalars().all()
    mastery_map = {m.concept_node_id: float(m.mastery_score) for m in masteries}

    return [await _schedule_to_out(session, r, course_map, node_map, mastery_map) for r in rows]


async def auto_plan_course_schedules(
    session: AsyncSession,
    *,
    knowledge: KnowledgeServiceProtocol,
    user_id: UUID,
    course: Course,
) -> list[ScheduleItemOut]:
    """
    Generate prioritized study sessions for a course ($0 AI):
    1. Score every concept node with `max(exam_weight, 0.2) * (1 - mastery) * urgency`.
    2. Prerequisite Backtracking: if a target node has a red prerequisite (`mastery < 0.5`),
       schedule the prerequisite BEFORE the target node.
    """
    graph = await knowledge.get_course_graph(course.id, user_id=user_id)
    if not graph.nodes:
        return []

    masteries = (
        await session.execute(select(UserConceptMastery).where(UserConceptMastery.user_id == user_id))
    ).scalars().all()
    mastery_map = {m.concept_node_id: float(m.mastery_score) for m in masteries}

    urgency = compute_urgency_factor(course.exam_date)
    node_by_id = {n.id: n for n in graph.nodes}

    # Build direct prerequisite map: target -> list[prereq_source]
    prereqs_of: dict[UUID, list[UUID]] = {}
    for edge in graph.edges:
        if edge.edge_type == "PREREQUISITE":
            prereqs_of.setdefault(edge.target_node_id, []).append(edge.source_node_id)

    scored_nodes: list[tuple[float, Any, float]] = []
    for node in graph.nodes:
        m_score = mastery_map.get(node.id, float(node.mastery_score))
        if m_score >= 0.9:
            continue
        p_score = compute_priority_score(node.exam_weight, m_score, urgency)
        scored_nodes.append((p_score, node, m_score))

    if not scored_nodes:
        scored_nodes = [
            (compute_priority_score(n.exam_weight, mastery_map.get(n.id, 0.5), urgency), n, mastery_map.get(n.id, 0.5))
            for n in graph.nodes
        ]

    scored_nodes.sort(key=lambda item: item[0], reverse=True)

    # Prerequisite-aware ordering: insert red prerequisites immediately before their dependent target
    ordered: list[tuple[float, Any, float]] = []
    seen: set[UUID] = set()
    for p_score, node, m_score in scored_nodes[:4]:
        for pre_id in prereqs_of.get(node.id, []):
            pre_node = node_by_id.get(pre_id)
            if pre_node is not None and pre_id not in seen:
                pre_mastery = mastery_map.get(pre_id, float(pre_node.mastery_score))
                if pre_mastery < 0.5:
                    pre_priority = max(p_score, compute_priority_score(pre_node.exam_weight, pre_mastery, urgency))
                    ordered.append((pre_priority, pre_node, pre_mastery))
                    seen.add(pre_id)
        if node.id not in seen:
            ordered.append((p_score, node, m_score))
            seen.add(node.id)

    # Replace existing PLANNED sessions for this course so re-running auto-plan stays clean
    existing_planned = (
        await session.execute(
            select(StudySchedule).where(
                StudySchedule.user_id == user_id,
                StudySchedule.course_id == course.id,
                StudySchedule.status == "PLANNED",
            )
        )
    ).scalars().all()
    for old in existing_planned:
        await session.delete(old)
    await session.flush()

    today = date.today()
    created_rows: list[StudySchedule] = []
    for idx, (p_score, node, _m_score) in enumerate(ordered[:4]):
        sched_date = today + timedelta(days=idx + 1)
        row = StudySchedule(
            user_id=user_id,
            course_id=course.id,
            concept_node_ids=[node.id],
            title=f"Ôn trọng tâm {course.code}: {node.label}",
            scheduled_date=sched_date,
            duration_minutes=45 if node.is_exam_hotspot else 30,
            priority_score=p_score,
            status="PLANNED",
        )
        session.add(row)
        created_rows.append(row)

    await session.commit()
    return await list_schedules(session, user_id=user_id, course_id=course.id)


async def update_schedule_status(
    session: AsyncSession,
    *,
    user_id: UUID,
    schedule_id: UUID,
    status: Literal["PLANNED", "IN_PROGRESS", "DONE", "SKIPPED"],
) -> ScheduleItemOut:
    row = await session.get(StudySchedule, schedule_id)
    if row is None or row.user_id != user_id:
        raise AppError("NOT_FOUND", "Không tìm thấy phiên học trong kế hoạch.", status_code=404)

    was_done = row.status == "DONE"
    row.status = status
    await session.flush()

    # Auto-Journal hook when a planned study session is marked DONE
    if status == "DONE" and not was_done:
        course = await session.get(Course, row.course_id)
        code = course.code if course else "COURSE"
        await record_study_milestone_journal(
            session,
            user_id=user_id,
            course_id=row.course_id,
            title=f"Hoàn thành phiên học: {row.title}",
            summary=(
                f"Đã hoàn tất buổi học {row.duration_minutes} phút thuộc lộ trình môn {code} "
                f"(ưu tiên {row.priority_score:.2f})."
            ),
            entry_type="milestone",
        )

    await session.commit()
    await session.refresh(row)

    course = await session.get(Course, row.course_id)
    nodes = (await session.execute(select(ConceptNode).where(ConceptNode.course_id == row.course_id))).scalars().all()
    masteries = (
        await session.execute(select(UserConceptMastery).where(UserConceptMastery.user_id == user_id))
    ).scalars().all()

    return await _schedule_to_out(
        session,
        row,
        {course.id: course} if course else {},
        {str(n.id): n for n in nodes},
        {m.concept_node_id: float(m.mastery_score) for m in masteries},
    )
