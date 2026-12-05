"""Unit tests proving VertexGateway MOCK_AI, Circuit Breaker, no-400 fallback, and $5 FinOps guard."""

from __future__ import annotations

import math

import pytest

from core.config import Settings
from core.schemas import CamelModel
from core.vertex_gateway import BudgetExceededError, GatewayResponse, UpstreamAIError, VertexGateway


class SampleQuizOutput(CamelModel):
    question: str
    answer_index: int
    confidence: float


class FakeHttpError(Exception):
    def __init__(self, status_code: int, message: str = "upstream failure") -> None:
        super().__init__(message)
        self.status_code = status_code


@pytest.mark.asyncio
async def test_mock_ai_returns_schema_and_768d_embeddings_at_zero_cost() -> None:
    gw = VertexGateway(settings=Settings(mock_ai=True))

    resp = await gw.generate_text(
        "Tạo 1 câu hỏi về cây AVL",
        task_tier="standard",
        response_schema=SampleQuizOutput,
        module="m2",
    )
    assert resp.mocked is True
    assert resp.estimated_usd == 0.0
    assert isinstance(resp.parsed, SampleQuizOutput)
    assert gw.get_budget_status().spent_usd == 0.0

    vectors = await gw.embed_texts(["Cây AVL", "Cây AVL", "Giải tích 1"], module="m1")
    assert len(vectors) == 3
    assert len(vectors[0]) == 768
    assert vectors[0] == vectors[1]  # deterministic
    assert vectors[0] != vectors[2]
    norm = math.sqrt(sum(x * x for x in vectors[0]))
    assert abs(norm - 1.0) < 1e-3


@pytest.mark.asyncio
async def test_http_400_never_retries_and_never_falls_back() -> None:
    calls: list[tuple[str, str]] = []

    async def fail_400(model_id: str, location: str, _payload: dict) -> GatewayResponse:
        calls.append((model_id, location))
        raise FakeHttpError(400, "Invalid JSON schema")

    gw = VertexGateway(
        settings=Settings(_env_file=None, mock_ai=False, google_cloud_location="us-central1"),
        base_backoff_sec=0.001,
        _live_invoker=fail_400,
    )

    with pytest.raises(UpstreamAIError) as exc_info:
        await gw.generate_text("bad prompt", task_tier="standard", module="m2")

    assert exc_info.value.status_code == 400
    assert len(calls) == 1  # Strictly NO retry and NO fallback on 400!


@pytest.mark.asyncio
async def test_fallback_chain_and_circuit_breaker_open_on_503() -> None:
    calls: list[tuple[str, str]] = []

    async def flaky_invoker(model_id: str, location: str, _payload: dict) -> GatewayResponse:
        calls.append((model_id, location))
        if (model_id, location) == ("gemini-2.5-flash", "us-central1"):
            raise FakeHttpError(503, "Service Unavailable")
        return GatewayResponse(
            text="Recovered via global fallback",
            model_id=model_id,
            location=location,
            input_tokens=100,
            output_tokens=50,
            estimated_usd=0.0002,
        )

    gw = VertexGateway(
        settings=Settings(_env_file=None, mock_ai=False, google_cloud_location="us-central1"),
        max_retries_per_target=2,
        failure_threshold=3,
        base_backoff_sec=0.001,
        _live_invoker=flaky_invoker,
    )

    # First call: 3 failures open breaker on (flash, us-central1), then falls back to (flash, global)
    resp1 = await gw.generate_text("hello", task_tier="standard", module="m2")
    assert resp1.model_id == "gemini-2.5-flash"
    assert resp1.location == "global"
    assert gw._get_breaker("gemini-2.5-flash", "us-central1").state == "OPEN"

    # Second call: skips OPEN primary directly and hits (flash, global) on first try
    calls.clear()
    resp2 = await gw.generate_text("hello again", task_tier="standard", module="m2")
    assert resp2.location == "global"
    assert calls == [("gemini-2.5-flash", "global")]


@pytest.mark.asyncio
async def test_finops_soft_cap_degrades_to_lite_and_hard_cap_blocks() -> None:
    observed: list[tuple[str, bool]] = []

    async def ok_invoker(model_id: str, location: str, payload: dict) -> GatewayResponse:
        observed.append((model_id, bool(payload.get("disable_thinking"))))
        return GatewayResponse(
            text="ok",
            model_id=model_id,
            location=location,
            estimated_usd=0.05,
        )

    gw = VertexGateway(
        settings=Settings(
            _env_file=None,
            mock_ai=False,
            budget_total_usd=5.00,
            budget_soft_cap_usd=3.50,
            budget_hard_cap_usd=4.50,
        ),
        _live_invoker=ok_invoker,
    )

    # Push spend to $3.55 -> DEGRADED_LITE must force gemini-2.5-flash-lite & disable_thinking=True
    gw.set_spent_usd(3.55)
    assert gw.get_budget_status().mode == "DEGRADED_LITE"
    resp = await gw.generate_text("heavy reasoning task", task_tier="reasoning", module="m2")
    assert resp.model_id == "gemini-2.5-flash-lite"
    assert resp.degraded is True
    assert observed[-1] == ("gemini-2.5-flash-lite", True)

    # Push spend to $4.50 -> BUDGET_EXCEEDED must block immediately
    gw.set_spent_usd(4.50)
    assert gw.get_budget_status().mode == "BUDGET_EXCEEDED"
    with pytest.raises(BudgetExceededError) as exc_info:
        await gw.generate_text("blocked call", task_tier="lite", module="m2")
    assert exc_info.value.code == "BUDGET_EXCEEDED"
    assert exc_info.value.status_code == 429


@pytest.mark.asyncio
async def test_backup_api_keys_failover_on_429_and_403() -> None:
    visited: list[tuple[str, str]] = []

    async def quota_fail_primary(model_id: str, location: str, _payload: dict) -> GatewayResponse:
        visited.append((model_id, location))
        if not location.startswith("backup:"):
            raise FakeHttpError(403, "Quota or billing exhausted on primary project")
        if location == "backup:0":
            raise FakeHttpError(429, "Rate limited on backup 0")
        return GatewayResponse(
            text="Recovered on backup teammate key #2",
            model_id=model_id,
            location=location,
            estimated_usd=0.0001,
        )

    gw = VertexGateway(
        settings=Settings(
            _env_file=None,
            mock_ai=False,
            google_cloud_location="us-central1",
            google_backup_api_keys="gemini:key_member_2,vertex:key_member_3",
        ),
        max_retries_per_target=0,
        base_backoff_sec=0.001,
        _live_invoker=quota_fail_primary,
    )

    resp = await gw.generate_text("test failover", task_tier="lite", module="m2")
    assert resp.location == "backup:1"
    assert resp.text == "Recovered on backup teammate key #2"
    assert ("gemini-2.5-flash-lite", "backup:0") in visited
    assert ("gemini-2.5-flash-lite", "backup:1") in visited
