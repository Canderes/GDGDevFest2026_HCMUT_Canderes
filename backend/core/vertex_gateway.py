"""
Centralized 100% Google AI Gateway (M0 Exclusive Owner of `google.genai.Client`).

Features:
- 100% Google AI Models ONLY (gemini-2.5-flash, gemini-2.5-flash-lite, gemini-embedding-001)
- 3-State Circuit Breaker (CLOSED / OPEN / HALF_OPEN) per (model, location)
- Exponential Backoff with Full Jitter ONLY for transient errors (429/500/503/timeout)
- Strict NO-RETRY and NO-FALLBACK on HTTP 400 (client/schema validation errors)
- FinOps $5 USD / member Credit Guard ($3.50 soft degrade -> flash-lite, $4.50 hard block)
- Deterministic `MOCK_AI=true` mode ($0 token) for unit/integration tests and UI dev
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import math
import random
import time
from collections.abc import AsyncGenerator, Awaitable, Callable
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel

from core.config import Settings, get_settings
from core.schemas import AppError, BudgetStatusSchema

TaskTier = Literal["lite", "standard", "reasoning"]
ModuleTag = Literal["m0", "m1", "m2"]

# Conservative USD pricing per 1,000,000 tokens (100% Google Gemini + Embeddings)
MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "gemini-2.5-flash-lite": (0.10, 0.40),
    "gemini-2.5-flash": (0.30, 2.50),
    "gemini-3.5-flash-lite": (0.10, 0.40),
    "gemini-3.5-flash": (0.30, 2.50),
    "gemini-embedding-001": (0.15, 0.00),
    "text-embedding-005": (0.15, 0.00),
}

TRANSIENT_HTTP_CODES = {408, 429, 500, 502, 503, 504}


class UpstreamAIError(AppError):
    """Raised when Google AI upstream fails or rejects a request."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        upstream_code: int | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            code="UPSTREAM_AI_ERROR",
            message=message,
            status_code=status_code,
            details={"upstreamCode": upstream_code, **(details or {})},
        )
        self.upstream_code = upstream_code


class BudgetExceededError(AppError):
    """Raised when cumulative FinOps spend reaches BUDGET_HARD_CAP_USD."""

    def __init__(self, spent_usd: float, hard_cap_usd: float) -> None:
        super().__init__(
            code="BUDGET_EXCEEDED",
            message=(
                f"Đã chạm ngưỡng bảo vệ ngân sách AI (${spent_usd:.2f} / ${hard_cap_usd:.2f}). "
                "Hệ thống tạm giữ quỹ dự phòng cho Demo."
            ),
            status_code=429,
            details={"spentUsd": round(spent_usd, 6), "hardCapUsd": hard_cap_usd},
        )


@dataclass
class GatewayResponse:
    """Normalized return object from VertexGateway text/multimodal calls."""

    text: str
    parsed: Any | None = None
    model_id: str = "gemini-2.5-flash-lite"
    location: str = "mock"
    input_tokens: int = 0
    output_tokens: int = 0
    thoughts_tokens: int = 0
    cached_tokens: int = 0
    estimated_usd: float = 0.0
    raw_content: Any | None = None  # Preserves Gemini candidate content (thought_signature) for M2 ReAct
    degraded: bool = False
    mocked: bool = False


@dataclass
class CircuitBreakerState:
    """Per-(model, location) 3-state Circuit Breaker."""

    failure_threshold: int = 3
    recovery_timeout_sec: float = 30.0
    state: Literal["CLOSED", "OPEN", "HALF_OPEN"] = "CLOSED"
    consecutive_failures: int = 0
    opened_at: float = 0.0

    def allow_request(self, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        if self.state == "CLOSED":
            return True
        if self.state == "OPEN":
            if (now - self.opened_at) >= self.recovery_timeout_sec:
                self.state = "HALF_OPEN"
                return True
            return False
        # HALF_OPEN allows a single probe
        return True

    def record_success(self) -> None:
        self.state = "CLOSED"
        self.consecutive_failures = 0
        self.opened_at = 0.0

    def record_failure(self, now: float | None = None) -> None:
        now = time.monotonic() if now is None else now
        self.consecutive_failures += 1
        if self.state == "HALF_OPEN" or self.consecutive_failures >= self.failure_threshold:
            self.state = "OPEN"
            self.opened_at = now


def estimate_cost_usd(
    model_id: str,
    input_tokens: int,
    output_tokens: int,
    thoughts_tokens: int = 0,
    cached_tokens: int = 0,
) -> float:
    """Compute conservative USD estimate for a Google AI model call."""
    in_price, out_price = MODEL_PRICING_PER_1M.get(model_id, (0.30, 2.50))
    billable_in = max(0, input_tokens - cached_tokens) + int(cached_tokens * 0.25)
    billable_out = output_tokens + thoughts_tokens
    return round((billable_in / 1_000_000.0) * in_price + (billable_out / 1_000_000.0) * out_price, 6)


def _extract_status_code(exc: Exception) -> int | None:
    """Best-effort extraction of HTTP status code from google-genai or custom errors."""
    for attr in ("code", "status_code", "upstream_code"):
        val = getattr(exc, attr, None)
        if isinstance(val, int) and 100 <= val <= 599:
            return val
    msg = str(exc)
    for code in (400, 401, 403, 404, 429, 500, 502, 503, 504):
        if f" {code} " in f" {msg} " or f"status={code}" in msg or f"({code})" in msg:
            return code
    return None


def _is_transient_error(exc: Exception) -> bool:
    """Classify retryable errors; HTTP 400 is NEVER transient."""
    code = _extract_status_code(exc)
    if code == 400 or code in (401, 403, 404):
        return False
    if code in TRANSIENT_HTTP_CODES:
        return True
    return isinstance(exc, (TimeoutError, asyncio.TimeoutError, ConnectionError))


def _deterministic_embedding(text: str, output_dim: int = 768) -> list[float]:
    """Generate deterministic, unit-normalized 768-dim vector for MOCK_AI=true."""
    values: list[float] = []
    seed_bytes = text.encode("utf-8")
    counter = 0
    while len(values) < output_dim:
        digest = hashlib.sha256(seed_bytes + counter.to_bytes(4, "big")).digest()
        for i in range(0, len(digest), 4):
            if len(values) >= output_dim:
                break
            raw = int.from_bytes(digest[i : i + 4], "big", signed=False)
            values.append((raw / 2**31) - 1.0)
        counter += 1
    norm = math.sqrt(sum(v * v for v in values)) or 1.0
    return [round(v / norm, 6) for v in values]


def _strip_heavy_json_schema_bounds(node: Any) -> Any:
    """Strip large array/string/numeric bounds that overflow Gemini's constrained-decoding state machine."""
    if isinstance(node, dict):
        return {
            k: _strip_heavy_json_schema_bounds(v)
            for k, v in node.items()
            if k not in {"maxItems", "minItems", "maxLength", "minLength", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum"}
        }
    if isinstance(node, list):
        return [_strip_heavy_json_schema_bounds(item) for item in node]
    return node


def _build_mock_schema_payload(schema_cls: type[BaseModel]) -> BaseModel:
    """Construct a valid minimal instance of any Pydantic v2 schema for MOCK_AI=true."""
    sample: dict[str, Any] = {}
    for field_name, field_info in schema_cls.model_fields.items():
        if not field_info.is_required():
            continue
        ann = field_info.annotation
        if ann is str:
            sample[field_name] = f"mock_{field_name}"
        elif ann is int:
            sample[field_name] = 1
        elif ann is float:
            sample[field_name] = 0.75
        elif ann is bool:
            sample[field_name] = True
        elif getattr(ann, "__origin__", None) is list:
            sample[field_name] = []
        elif getattr(ann, "__origin__", None) is dict:
            sample[field_name] = {}
        else:
            sample[field_name] = f"mock_{field_name}"
    return schema_cls.model_validate(sample)


LiveInvoker = Callable[[str, str, dict[str, Any]], Awaitable[GatewayResponse]]
UsageRecorder = Callable[[dict[str, Any]], Awaitable[None]]


@dataclass
class VertexGateway:
    """Single centralized Google AI Gateway enforcing 100% Google AI + $5 FinOps safety."""

    settings: Settings = field(default_factory=get_settings)
    max_retries_per_target: int = 2
    base_backoff_sec: float = 0.25
    failure_threshold: int = 3
    recovery_timeout_sec: float = 30.0
    _spent_usd: float = 0.0
    _breakers: dict[tuple[str, str], CircuitBreakerState] = field(default_factory=dict)
    _clients: dict[str, Any] = field(default_factory=dict)
    _live_invoker: LiveInvoker | None = None
    _usage_recorder: UsageRecorder | None = None

    def _get_breaker(self, model_id: str, location: str) -> CircuitBreakerState:
        key = (model_id, location)
        if key not in self._breakers:
            self._breakers[key] = CircuitBreakerState(
                failure_threshold=self.failure_threshold,
                recovery_timeout_sec=self.recovery_timeout_sec,
            )
        return self._breakers[key]

    def _get_genai_client(self, location: str) -> Any:
        """
        Lazily initialize `google.genai.Client` with SDK hidden retries disabled.
        Supports primary Vertex AI / Gemini API targets AND backup teammate API keys (`backup:<idx>`).
        This is the ONLY place in the entire repository allowed to instantiate `genai.Client()`.
        """
        if location not in self._clients:
            from google import genai
            from google.genai import types

            http_opts = types.HttpOptions(timeout=30_000)
            if location.startswith("backup:"):
                idx = int(location.split(":", 1)[1])
                use_vertex, api_key = self.settings.backup_api_keys_list[idx]
                if use_vertex:
                    self._clients[location] = genai.Client(
                        vertexai=True,
                        api_key=api_key,
                        http_options=http_opts,
                    )
                else:
                    self._clients[location] = genai.Client(
                        api_key=api_key,
                        http_options=http_opts,
                    )
            elif self.settings.google_genai_use_vertexai:
                if self.settings.google_api_key and not self.settings.google_cloud_project:
                    self._clients[location] = genai.Client(
                        vertexai=True,
                        api_key=self.settings.google_api_key,
                        http_options=http_opts,
                    )
                else:
                    self._clients[location] = genai.Client(
                        vertexai=True,
                        project=self.settings.google_cloud_project,
                        location=location,
                        http_options=http_opts,
                    )
            else:
                self._clients[location] = genai.Client(
                    api_key=self.settings.google_api_key,
                    http_options=http_opts,
                )
        return self._clients[location]

    def add_spent_usd(self, delta_usd: float) -> None:
        """Update in-memory cumulative spend tracker."""
        self._spent_usd = round(max(0.0, self._spent_usd + delta_usd), 6)

    def set_spent_usd(self, total_usd: float) -> None:
        """Sync cumulative spend from DB ledger (token_usage_logs)."""
        self._spent_usd = round(max(0.0, total_usd), 6)

    def get_budget_status(self) -> BudgetStatusSchema:
        total = self.settings.budget_total_usd
        soft = self.settings.budget_soft_cap_usd
        hard = self.settings.budget_hard_cap_usd
        spent = self._spent_usd
        if spent >= hard:
            mode: Literal["NORMAL", "DEGRADED_LITE", "BUDGET_EXCEEDED"] = "BUDGET_EXCEEDED"
        elif spent >= soft:
            mode = "DEGRADED_LITE"
        else:
            mode = "NORMAL"
        return BudgetStatusSchema(
            total_budget_usd=total,
            spent_usd=round(spent, 6),
            remaining_usd=round(max(0.0, total - spent), 6),
            soft_cap_usd=soft,
            hard_cap_usd=hard,
            mode=mode,
        )

    def _resolve_fallback_chain(self, task_tier: TaskTier) -> tuple[list[tuple[str, str]], bool]:
        """Build 100% Google AI fallback chain respecting FinOps soft cap ($3.50) + teammate backup keys."""
        status = self.get_budget_status()
        if status.mode == "BUDGET_EXCEEDED":
            raise BudgetExceededError(status.spent_usd, status.hard_cap_usd)

        primary_loc = self.settings.google_cloud_location or "us-central1"
        degraded = status.mode == "DEGRADED_LITE"
        std_model = self.settings.google_standard_model or "gemini-2.5-flash"
        lite_model = self.settings.google_lite_model or "gemini-2.5-flash-lite"
        backup_targets = [f"backup:{i}" for i in range(len(self.settings.backup_api_keys_list))]

        if task_tier == "lite" or degraded:
            chain: list[tuple[str, str]] = [
                (lite_model, primary_loc),
                (lite_model, "global"),
            ]
            chain.extend((lite_model, b) for b in backup_targets)
            return chain, degraded

        chain = [
            (std_model, primary_loc),
            (std_model, "global"),
            (lite_model, "global"),
        ]
        chain.extend((lite_model, b) for b in backup_targets)
        return chain, False

    async def _record_usage(
        self,
        *,
        user_id: UUID | None,
        module: ModuleTag,
        response: GatewayResponse,
    ) -> None:
        if response.estimated_usd > 0:
            self.add_spent_usd(response.estimated_usd)

        payload = {
            "user_id": user_id,
            "module": module,
            "model_id": response.model_id,
            "input_tokens": response.input_tokens,
            "output_tokens": response.output_tokens,
            "thoughts_tokens": response.thoughts_tokens,
            "cached_tokens": response.cached_tokens,
            "estimated_usd": Decimal(str(response.estimated_usd)),
        }
        if self._usage_recorder is not None:
            await self._usage_recorder(payload)

    async def _invoke_google_live(
        self,
        model_id: str,
        location: str,
        request_payload: dict[str, Any],
    ) -> GatewayResponse:
        """Default live transport calling Google Unified SDK (`google-genai`)."""
        if self._live_invoker is not None:
            return await self._live_invoker(model_id, location, request_payload)

        from google.genai import types

        client = self._get_genai_client(location)
        config_kwargs: dict[str, Any] = {
            "max_output_tokens": request_payload.get("max_output_tokens", 1024),
        }
        if request_payload.get("system_instruction"):
            config_kwargs["system_instruction"] = request_payload["system_instruction"]
        schema_cls = request_payload.get("response_schema")
        if schema_cls is not None:
            config_kwargs["response_mime_type"] = "application/json"
            if isinstance(schema_cls, type) and issubclass(schema_cls, BaseModel):
                config_kwargs["response_json_schema"] = _strip_heavy_json_schema_bounds(
                    schema_cls.model_json_schema()
                )
            else:
                config_kwargs["response_schema"] = schema_cls
        if request_payload.get("tools"):
            config_kwargs["tools"] = request_payload["tools"]
        elif request_payload.get("enable_code_execution"):
            config_kwargs["tools"] = [types.Tool(code_execution=types.ToolCodeExecution())]

        # Disable thinking when degraded to lite to protect $5 credits (Gemini 2.5 supports thinking_budget=0)
        if request_payload.get("disable_thinking") and model_id.startswith("gemini-2.5"):
            config_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)

        config = types.GenerateContentConfig(**config_kwargs)
        contents = request_payload["contents"]

        raw = await asyncio.to_thread(
            client.models.generate_content,
            model=model_id,
            contents=contents,
            config=config,
        )

        usage = getattr(raw, "usage_metadata", None)
        in_tok = int(getattr(usage, "prompt_token_count", 0) or 0)
        out_tok = int(getattr(usage, "candidates_token_count", 0) or 0)
        thoughts_tok = int(getattr(usage, "thoughts_token_count", 0) or 0)
        cached_tok = int(getattr(usage, "cached_content_token_count", 0) or 0)
        cost = estimate_cost_usd(model_id, in_tok, out_tok, thoughts_tok, cached_tok)

        text_val = getattr(raw, "text", "") or ""
        parsed_val = getattr(raw, "parsed", None)
        if schema_cls is not None and isinstance(schema_cls, type) and issubclass(schema_cls, BaseModel):
            try:
                if isinstance(parsed_val, dict):
                    parsed_val = schema_cls.model_validate(parsed_val)
                elif parsed_val is None and text_val.strip():
                    parsed_val = schema_cls.model_validate_json(text_val)
            except Exception:
                parsed_val = None
        raw_content = None
        candidates = getattr(raw, "candidates", None)
        if candidates:
            raw_content = getattr(candidates[0], "content", None)

        return GatewayResponse(
            text=text_val,
            parsed=parsed_val,
            model_id=model_id,
            location=location,
            input_tokens=in_tok,
            output_tokens=out_tok,
            thoughts_tokens=thoughts_tok,
            cached_tokens=cached_tok,
            estimated_usd=cost,
            raw_content=raw_content,
            degraded=bool(request_payload.get("degraded", False)),
            mocked=False,
        )

    async def _execute_with_resilience(
        self,
        *,
        task_tier: TaskTier,
        request_payload: dict[str, Any],
        user_id: UUID | None,
        module: ModuleTag,
    ) -> GatewayResponse:
        chain, degraded = self._resolve_fallback_chain(task_tier)
        request_payload["degraded"] = degraded
        request_payload["disable_thinking"] = degraded or task_tier == "lite"

        last_error: Exception | None = None

        for model_id, location in chain:
            breaker = self._get_breaker(model_id, location)
            if not breaker.allow_request():
                continue

            for attempt in range(self.max_retries_per_target + 1):
                try:
                    resp = await self._invoke_google_live(model_id, location, request_payload)
                    resp.degraded = degraded
                    breaker.record_success()
                    await self._record_usage(user_id=user_id, module=module, response=resp)
                    return resp
                except Exception as exc:  # noqa: BLE001
                    last_error = exc
                    status_code = _extract_status_code(exc)

                    # Rule 01 / SOTA Rule: NEVER retry and NEVER fallback on HTTP 400!
                    if status_code == 400:
                        raise UpstreamAIError(
                            f"Yêu cầu gửi Google AI không hợp lệ (HTTP 400): {exc}",
                            status_code=400,
                            upstream_code=400,
                        ) from exc

                    # Auth/quota/retired-model failure (401/403/404) can fail over to next target/backup key
                    if status_code in (401, 403, 404) and len(chain) > 1:
                        breaker.record_failure()
                        break

                    if not _is_transient_error(exc):
                        raise UpstreamAIError(
                            f"Lỗi không thể thử lại từ Google AI: {exc}",
                            status_code=502,
                            upstream_code=status_code,
                        ) from exc

                    breaker.record_failure()
                    if breaker.state == "OPEN":
                        # Circuit opened -> immediately move to next fallback target
                        break

                    if attempt < self.max_retries_per_target:
                        max_delay = self.base_backoff_sec * (2**attempt)
                        await asyncio.sleep(random.uniform(0.0, max_delay))

        raise UpstreamAIError(
            f"Tất cả endpoint Google AI trong Fallback Chain đều đang bận hoặc mở Circuit Breaker: {last_error}",
            status_code=503,
            upstream_code=_extract_status_code(last_error) if last_error else 503,
        )

    async def generate_text(
        self,
        prompt: str | list[Any],
        *,
        task_tier: TaskTier = "standard",
        system_instruction: str | None = None,
        response_schema: type[BaseModel] | None = None,
        tools: list[Any] | None = None,
        max_output_tokens: int = 1024,
        user_id: UUID | None = None,
        module: ModuleTag = "m2",
    ) -> GatewayResponse:
        """Generate text or structured JSON via 100% Google AI (or deterministic MOCK_AI)."""
        if self.settings.mock_ai:
            parsed = _build_mock_schema_payload(response_schema) if response_schema else None
            text = (
                parsed.model_dump_json()
                if parsed is not None
                else f"[MOCK_AI:{task_tier}] Phản hồi giả lập cho: {str(prompt)[:120]}"
            )
            return GatewayResponse(
                text=text,
                parsed=parsed,
                model_id="gemini-2.5-flash-lite" if task_tier == "lite" else "gemini-2.5-flash",
                location="mock",
                estimated_usd=0.0,
                mocked=True,
            )

        return await self._execute_with_resilience(
            task_tier=task_tier,
            request_payload={
                "contents": prompt,
                "system_instruction": system_instruction,
                "response_schema": response_schema,
                "tools": tools,
                "max_output_tokens": max_output_tokens,
            },
            user_id=user_id,
            module=module,
        )

    async def generate_multimodal(
        self,
        parts: list[Any],
        *,
        task_tier: TaskTier = "standard",
        system_instruction: str | None = None,
        enable_code_execution: bool = False,
        response_schema: type[BaseModel] | None = None,
        max_output_tokens: int = 1536,
        user_id: UUID | None = None,
        module: ModuleTag = "m2",
    ) -> GatewayResponse:
        """Generate multimodal response (Socratic Snap & Verify, QnA image) via Google AI."""
        if self.settings.mock_ai:
            parsed = _build_mock_schema_payload(response_schema) if response_schema else None
            text = (
                parsed.model_dump_json()
                if parsed is not None
                else json.dumps(
                    {
                        "verified": True,
                        "codeExecutionUsed": enable_code_execution,
                        "summary": "[MOCK_AI] Đã kiểm chứng bài làm và chuẩn bị 3 cấp gợi ý Socratic.",
                    },
                    ensure_ascii=False,
                )
            )
            return GatewayResponse(
                text=text,
                parsed=parsed,
                model_id="gemini-2.5-flash",
                location="mock",
                estimated_usd=0.0,
                mocked=True,
            )

        return await self._execute_with_resilience(
            task_tier=task_tier,
            request_payload={
                "contents": parts,
                "system_instruction": system_instruction,
                "enable_code_execution": enable_code_execution,
                "response_schema": response_schema,
                "max_output_tokens": max_output_tokens,
            },
            user_id=user_id,
            module=module,
        )

    async def embed_texts(
        self,
        texts: list[str],
        *,
        task_type: str = "RETRIEVAL_DOCUMENT",
        output_dim: int = 768,
        user_id: UUID | None = None,
        module: ModuleTag = "m1",
    ) -> list[list[float]]:
        """Generate 768-dim Google AI embeddings (`gemini-embedding-001` -> `text-embedding-005`)."""
        if not texts:
            return []

        if self.settings.mock_ai:
            return [_deterministic_embedding(t, output_dim=output_dim) for t in texts]

        status = self.get_budget_status()
        if status.mode == "BUDGET_EXCEEDED":
            raise BudgetExceededError(status.spent_usd, status.hard_cap_usd)

        from google.genai import types

        primary_loc = self.settings.google_cloud_location or "us-central1"
        embed_targets: list[tuple[str, str]] = [
            ("gemini-embedding-001", primary_loc),
            ("text-embedding-005", primary_loc),
        ]
        for idx in range(len(self.settings.backup_api_keys_list)):
            embed_targets.append(("gemini-embedding-001", f"backup:{idx}"))

        last_error: Exception | None = None
        for model_id, target_loc in embed_targets:
            breaker = self._get_breaker(model_id, target_loc)
            if not breaker.allow_request():
                continue
            try:
                client = self._get_genai_client(target_loc)
                cfg = types.EmbedContentConfig(
                    task_type=task_type,
                    output_dimensionality=output_dim,
                )
                result = await asyncio.to_thread(
                    client.models.embed_content,
                    model=model_id,
                    contents=texts,
                    config=cfg,
                )
                vectors = [list(e.values) for e in result.embeddings]
                est_tokens = max(1, sum(len(t) for t in texts) // 4)
                cost = estimate_cost_usd(model_id, est_tokens, 0)
                breaker.record_success()
                await self._record_usage(
                    user_id=user_id,
                    module=module,
                    response=GatewayResponse(
                        text="",
                        model_id=model_id,
                        location=target_loc,
                        input_tokens=est_tokens,
                        estimated_usd=cost,
                    ),
                )
                return vectors
            except Exception as exc:  # noqa: BLE001
                last_error = exc
                if _extract_status_code(exc) == 400:
                    raise UpstreamAIError(f"Lỗi embedding 400: {exc}", status_code=400, upstream_code=400) from exc
                breaker.record_failure()

        raise UpstreamAIError(
            f"Không thể tạo embedding qua Google AI: {last_error}",
            status_code=503,
            upstream_code=503,
        )

    async def stream_text(
        self,
        prompt: str | list[Any],
        *,
        task_tier: TaskTier = "standard",
        system_instruction: str | None = None,
        max_output_tokens: int = 1024,
        user_id: UUID | None = None,
        module: ModuleTag = "m2",
    ) -> AsyncGenerator[str, None]:
        """Convenience text streamer yielding deltas (works seamlessly with MOCK_AI=true)."""
        resp = await self.generate_text(
            prompt,
            task_tier=task_tier,
            system_instruction=system_instruction,
            max_output_tokens=max_output_tokens,
            user_id=user_id,
            module=module,
        )
        words = resp.text.split(" ")
        for idx, word in enumerate(words):
            yield word + (" " if idx < len(words) - 1 else "")


def format_sse_event(payload: dict[str, Any]) -> str:
    """Format a Dual-Channel Typed SSE event line per specs/00-shared-contracts.md."""
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"
