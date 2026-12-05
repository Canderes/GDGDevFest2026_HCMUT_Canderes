"""Shared ownership guards for M2 routes (backend-enforced identity, Rule 04)."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from core.schemas import AppError
from db.models import Course


async def get_owned_course(session: AsyncSession, course_id: UUID, user_id: UUID) -> Course:
    """Return the course if it exists AND belongs to the authenticated user, else 404.

    404 (not 403) is used on purpose so other users' course IDs are not revealed.
    """
    course = await session.get(Course, course_id)
    if course is None or course.user_id != user_id:
        raise AppError("NOT_FOUND", "Không tìm thấy môn học.", status_code=404, details={"courseId": str(course_id)})
    return course
