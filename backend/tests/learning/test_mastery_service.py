"""Deterministic Mastery EMA + heatmap color tests ($0 AI)."""

from __future__ import annotations

import pytest

from modules.learning.mastery_service import ALPHA_MOCK_EXAM, ema_update, heatmap_color


def test_ema_update_formula() -> None:
    # (1 - 0.35) * 0.5 + 0.35 * 1.0 = 0.675
    assert ema_update(0.5, 1.0, 0.35) == pytest.approx(0.675)
    # all wrong from zero stays zero
    assert ema_update(0.0, 0.0, ALPHA_MOCK_EXAM) == 0.0


def test_ema_update_is_clamped_to_unit_interval() -> None:
    assert ema_update(1.4, 2.0, 0.5) == 1.0
    assert ema_update(-0.3, -1.0, 0.5) == 0.0
    assert ema_update(0.5, 1.0, 5.0) == 1.0  # alpha clamped to 1


def test_repeated_correct_attempts_converge_to_green() -> None:
    m = 0.0
    for _ in range(6):
        m = ema_update(m, 1.0, ALPHA_MOCK_EXAM)
    assert 0.9 < m <= 1.0
    assert heatmap_color(m) == "green"


@pytest.mark.parametrize(
    ("score", "color"),
    [(0.0, "red"), (0.499, "red"), (0.5, "yellow"), (0.79, "yellow"), (0.8, "green"), (1.0, "green")],
)
def test_heatmap_color_boundaries(score: float, color: str) -> None:
    assert heatmap_color(score) == color
