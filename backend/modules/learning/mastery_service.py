"""Deterministic Mastery EMA + Heatmap color mapping ($0 AI token — Rule 04 §1).

    mastery_new = (1 - alpha) * mastery_old + alpha * score
    color:  < 0.5 -> red | 0.5 .. 0.79 -> yellow | >= 0.8 -> green
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from db.models import UserConceptMastery

logger = logging.getLogger("canderes.m2.mastery")

HeatmapColor = Literal["red", "yellow", "green"]

# Bigger alpha = one attempt moves mastery more. Mock exams carry more evidence than a single flashcard.
ALPHA_MOCK_EXAM = 0.35
ALPHA_LESSON_QUIZ = 0.25
ALPHA_FLASHCARD = 0.15


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, float(value)))


def ema_update(old_mastery: float, attempt_score: float, alpha: float) -> float:
    """Exponential moving average update, clamped to [0, 1] and rounded for stable JSON."""
    alpha = _clamp01(alpha)
    new_value = (1.0 - alpha) * _clamp01(old_mastery) + alpha * _clamp01(attempt_score)
    return round(_clamp01(new_value), 4)


def heatmap_color(mastery: float) -> HeatmapColor:
    if mastery >= 0.8:
        return "green"
    if mastery >= 0.5:
        return "yellow"
    return "red"


async def get_mastery_map(session: AsyncSession, user_id: UUID, node_ids: list[UUID]) -> dict[UUID, float]:
    """Return {concept_node_id: mastery_score} for nodes the user has already practiced."""
    if not node_ids:
        return {}
    rows = (
        await session.execute(
            select(UserConceptMastery).where(
                UserConceptMastery.user_id == user_id,
                UserConceptMastery.concept_node_id.in_(node_ids),
            )
        )
    ).scalars().all()
    return {row.concept_node_id: float(row.mastery_score) for row in rows}


async def apply_concept_scores(
    session: AsyncSession,
    user_id: UUID,
    concept_scores: dict[UUID, float],
    alpha: float,
) -> list[dict[str, object]]:
    """Upsert EMA mastery for each concept and COMMIT.

    `concept_scores` maps concept_node_id -> score in [0, 1] for this attempt.
    Returns a list of {conceptNodeId, previousMastery, masteryScore, heatmapColor, attemptsCount}.
    If a node id does not exist in `concept_nodes` (e.g. Stub graph ids), the FK fails on PostgreSQL:
    we roll back only the mastery write and return [] instead of failing the whole request.
    """
    if not concept_scores:
        return []

    now = datetime.now(timezone.utc)
    existing = {
        row.concept_node_id: row
        for row in (
            await session.execute(
                select(UserConceptMastery).where(
                    UserConceptMastery.user_id == user_id,
                    UserConceptMastery.concept_node_id.in_(list(concept_scores.keys())),
                )
            )
        ).scalars().all()
    }

    updates: list[dict[str, object]] = []
    for node_id, score in concept_scores.items():
        row = existing.get(node_id)
        previous = float(row.mastery_score) if row is not None else 0.0
        new_value = ema_update(previous, score, alpha)
        if row is None:
            row = UserConceptMastery(
                user_id=user_id,
                concept_node_id=node_id,
                mastery_score=new_value,
                attempts_count=1,
                last_practiced_at=now,
            )
            session.add(row)
        else:
            row.mastery_score = new_value
            row.attempts_count = int(row.attempts_count or 0) + 1
            row.last_practiced_at = now
        updates.append(
            {
                "conceptNodeId": str(node_id),
                "previousMastery": round(previous, 4),
                "masteryScore": new_value,
                "heatmapColor": heatmap_color(new_value),
                "attemptsCount": int(row.attempts_count),
            }
        )

    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        logger.warning("Mastery update skipped: concept node ids not found in DB (stub graph?)")
        return []
    return updates
