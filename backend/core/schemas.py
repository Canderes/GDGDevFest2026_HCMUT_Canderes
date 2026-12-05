"""Shared Pydantic v2 wire schemas (mandatory camelCase JSON) & standard error envelopes (v2.1)."""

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


# --- M0 Core Schemas (Auth, Registration/Onboarding, Health, Profile, Courses, Calendar, Journals) ---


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
    # Flat fields aligned 1:1 with M3 HealthResponseSchema
    budget_used_usd: float
    budget_cap_usd: float
    budget_tier: Literal["NORMAL", "DEGRADED_LITE", "HARD_LOCK"]
    # Detailed FinOps telemetry
    budget: BudgetStatusSchema


class UserSummarySchema(CamelModel):
    id: UUID
    email: str
    display_name: str


class RegisterRequest(CamelModel):
    email: str
    password: str = Field(min_length=4, max_length=128)
    display_name: str = Field(min_length=1, max_length=120)
    major: str | None = None
    academic_year: int | None = Field(default=None, ge=1, le=6)
    target_gpa: float | None = Field(default=None, ge=0.0, le=4.0)
    background_summary: str | None = None
    initial_journal_note: str | None = None


class LoginRequest(CamelModel):
    email: str
    password: str | None = None
    display_name: str | None = None


class LoginResponse(CamelModel):
    access_token: str
    token_type: str = "bearer"
    onboarding_completed: bool = False
    user: UserSummarySchema


# Deprecated optional learning style (no longer forced as style tags in v2.1)
LearningStyle = Literal["visual_examples", "formal_theory", "practice_first"]


class UserProfileSchema(CamelModel):
    user_id: UUID
    display_name: str = "Sinh viên HCMUT"
    email: str = "sinh.vien@hcmut.edu.vn"
    major: str = "Khoa học Máy tính (HCMUT)"
    academic_year: int = Field(default=2, ge=1, le=6)
    target_gpa: float = Field(default=3.6, ge=0.0, le=4.0)
    onboarding_completed: bool = False
    background_summary: str = ""
    google_calendar_connected: bool = False
    learning_style: LearningStyle | None = None
    semantic_context: dict[str, Any] = Field(default_factory=dict)
    updated_at: datetime | None = None


class UserProfileUpdateRequest(CamelModel):
    display_name: str | None = None
    major: str | None = None
    academic_year: int | None = Field(default=None, ge=1, le=6)
    target_gpa: float | None = Field(default=None, ge=0.0, le=4.0)
    background_summary: str | None = None
    google_calendar_connected: bool | None = None
    learning_style: LearningStyle | None = None
    semantic_context: dict[str, Any] | None = None


class OnboardingRequest(CamelModel):
    major: str = Field(min_length=2, max_length=150)
    academic_year: int = Field(default=2, ge=1, le=6)
    target_gpa: float = Field(default=3.6, ge=0.0, le=4.0)
    background_summary: str = Field(min_length=1, max_length=2000)
    initial_journal_note: str | None = None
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


# --- Calendar Events (Local DB standalone first + optional Google Calendar sync) ---

CalendarEventType = Literal["exam", "deadline", "lab", "study", "personal"]
CalendarEventSource = Literal["local", "google_calendar"]
CalendarSyncStatus = Literal["local_only", "synced", "pending_sync", "sync_error"]


class CalendarEventSchema(CamelModel):
    id: UUID
    course_id: UUID | None = None
    event_date: date
    event_time: str = "08:00"
    end_time: str | None = None
    title: str
    description: str = ""
    event_type: CalendarEventType = "study"
    source: CalendarEventSource = "local"
    external_event_id: str | None = None
    sync_status: CalendarSyncStatus = "local_only"
    last_synced_at: datetime | None = None
    created_at: datetime | None = None


class CalendarEventCreateRequest(CamelModel):
    course_id: UUID | None = None
    event_date: date
    event_time: str = "08:00"
    end_time: str | None = None
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    event_type: CalendarEventType = "study"


class CalendarEventUpdateRequest(CamelModel):
    course_id: UUID | None = None
    event_date: date | None = None
    event_time: str | None = None
    end_time: str | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    event_type: CalendarEventType | None = None


class GoogleCalendarSyncRequest(CamelModel):
    access_token: str | None = None
    calendar_id: str = "primary"


class GoogleCalendarSyncResponse(CamelModel):
    mode: Literal["standalone_local", "synced"]
    connected: bool
    pushed_count: int = 0
    pulled_count: int = 0
    pending_local_count: int = 0
    message: str


# --- Learning & Exam Progress Journals ---

JournalEntryType = Literal["exam_reflection", "study_reflection", "onboarding_baseline", "milestone"]


class JournalEntrySchema(CamelModel):
    id: UUID
    course_id: UUID | None = None
    mock_exam_id: UUID | None = None
    entry_type: JournalEntryType = "study_reflection"
    title: str
    content_md: str = ""
    score_snapshot: float | None = None
    confidence_level: int | None = Field(default=None, ge=1, le=5)
    mistake_tags: list[str] = Field(default_factory=list)
    ai_insight: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class JournalCreateRequest(CamelModel):
    course_id: UUID | None = None
    mock_exam_id: UUID | None = None
    entry_type: JournalEntryType = "study_reflection"
    title: str = Field(min_length=1, max_length=200)
    content_md: str = ""
    score_snapshot: float | None = Field(default=None, ge=0.0, le=10.0)
    confidence_level: int | None = Field(default=None, ge=1, le=5)
    mistake_tags: list[str] = Field(default_factory=list)


class JournalUpdateRequest(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    content_md: str | None = None
    score_snapshot: float | None = Field(default=None, ge=0.0, le=10.0)
    confidence_level: int | None = Field(default=None, ge=1, le=5)
    mistake_tags: list[str] | None = None


class AutoExamJournalRequest(CamelModel):
    course_id: UUID | None = None
    mock_exam_id: UUID | None = None
    exam_title: str = Field(min_length=1, max_length=200)
    score_10: float = Field(ge=0.0, le=10.0)
    correct_count: int = Field(ge=0)
    total_count: int = Field(ge=1)
    weak_topics: list[str] = Field(default_factory=list)


class AutoExamJournalResponse(CamelModel):
    entry: JournalEntrySchema
    score_delta: float | None = None


class ExamProgressPointSchema(CamelModel):
    journal_id: UUID
    course_id: UUID | None = None
    mock_exam_id: UUID | None = None
    title: str
    score_snapshot: float | None = None
    confidence_level: int | None = None
    recorded_at: datetime


class ExamProgressSummarySchema(CamelModel):
    course_id: UUID | None = None
    total_attempts: int
    latest_score: float | None = None
    previous_score: float | None = None
    score_delta: float | None = None
    average_confidence: float | None = None
    timeline: list[ExamProgressPointSchema] = Field(default_factory=list)
