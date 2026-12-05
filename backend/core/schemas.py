"""Shared Pydantic v2 wire schemas (mandatory camelCase JSON) & standard error envelopes."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Base schema ensuring Python snake_case internally and JSON camelCase over HTTP/SSE."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


class ErrorDetail(CamelModel):
    code: str
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorResponse(CamelModel):
    error: ErrorDetail


class AppError(Exception):
    """Structured domain error serialized into standard ErrorResponse."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}


# --- M0 Core Schemas (Auth, Health, Profile, Courses, Calendar Events) ---


class BudgetStatusSchema(CamelModel):
    total_budget_usd: float
    spent_usd: float
    remaining_usd: float
    soft_cap_usd: float
    hard_cap_usd: float
    mode: Literal["NORMAL", "DEGRADED_LITE", "BUDGET_EXCEEDED"]


class HealthResponse(CamelModel):
    status: Literal["ok", "degraded"]
    database: Literal["ok", "error"]
    pgvector: bool
    mock_ai: bool
    loaded_modules: list[str]
    budget: BudgetStatusSchema


class UserSummarySchema(CamelModel):
    id: UUID
    email: str
    display_name: str


class LoginRequest(CamelModel):
    email: str
    password: str | None = None
    display_name: str | None = None


class LoginResponse(CamelModel):
    access_token: str
    token_type: str = "bearer"
    user: UserSummarySchema


LearningStyle = Literal["visual_examples", "formal_theory", "practice_first"]


class UserProfileSchema(CamelModel):
    user_id: UUID
    display_name: str = "Sinh viên HCMUT"
    email: str = "sinh.vien@hcmut.edu.vn"
    major: str = "Khoa học Máy tính (HCMUT)"
    academic_year: int = Field(default=2, ge=1, le=6)
    learning_style: LearningStyle = "visual_examples"
    target_gpa: float = Field(default=3.6, ge=0.0, le=4.0)
    semantic_context: dict[str, Any] = Field(default_factory=dict)
    updated_at: datetime | None = None


class UserProfileUpdateRequest(CamelModel):
    display_name: str | None = None
    major: str | None = None
    academic_year: int | None = Field(default=None, ge=1, le=6)
    learning_style: LearningStyle | None = None
    target_gpa: float | None = Field(default=None, ge=0.0, le=4.0)
    semantic_context: dict[str, Any] | None = None


class CourseSchema(CamelModel):
    id: UUID
    code: str
    title: str
    semester: str = "HK261"
    exam_date: date | None = None
    created_at: datetime | None = None


class CourseCreateRequest(CamelModel):
    code: str = Field(min_length=2, max_length=32)
    title: str = Field(min_length=2, max_length=200)
    semester: str = Field(default="HK261", min_length=2, max_length=32)
    exam_date: date | None = None


CalendarEventType = Literal["exam", "deadline", "lab", "study"]


class CalendarEventSchema(CamelModel):
    id: UUID
    course_id: UUID | None = None
    event_date: date
    event_time: str = "08:00"
    title: str
    event_type: CalendarEventType = "study"
    created_at: datetime | None = None


class CalendarEventCreateRequest(CamelModel):
    course_id: UUID | None = None
    event_date: date
    event_time: str = "08:00"
    title: str = Field(min_length=1, max_length=200)
    event_type: CalendarEventType = "study"
