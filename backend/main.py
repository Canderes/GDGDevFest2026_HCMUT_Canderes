"""
Canderes StudyOS FastAPI Entrypoint (M0 Core v2.1 + Auto-Discovery for M1 & M2 Modules).

M1 & M2 Agents:
  Just create `router = APIRouter(...)` inside:
    - `backend/modules/knowledge/router.py` (M1)
    - `backend/modules/agents/router.py`    (M2)
    - `backend/modules/learning/router.py`  (M2)
  This file discovers & mounts them automatically under `/api/v1` — no edits to `main.py` needed!
"""

from __future__ import annotations

import importlib
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.auth import (
    DEMO_USER_DISPLAY_NAME,
    DEMO_USER_EMAIL,
    DEMO_USER_ID,
    create_access_token,
    get_current_user_id,
    hash_password,
    verify_password,
)
from core.config import get_settings
from core.dependencies import get_db, get_gateway
from core.journal_service import (
    record_exam_completion_journal,
    record_onboarding_journal,
)
from core.schemas import (
    AppError,
    AutoExamJournalRequest,
    AutoExamJournalResponse,
    CalendarEventCreateRequest,
    CalendarEventSchema,
    CalendarEventUpdateRequest,
    CourseCreateRequest,
    CourseSchema,
    ErrorDetail,
    ErrorResponse,
    ExamProgressPointSchema,
    ExamProgressSummarySchema,
    GoogleCalendarSyncRequest,
    GoogleCalendarSyncResponse,
    HealthResponse,
    JournalCreateRequest,
    JournalEntrySchema,
    JournalEntryType,
    JournalUpdateRequest,
    LoginRequest,
    LoginResponse,
    OnboardingRequest,
    RegisterRequest,
    UserProfileSchema,
    UserProfileUpdateRequest,
    UserSummarySchema,
)
from core.vertex_gateway import VertexGateway
from db.models import CalendarEvent, Course, ExamDnaReport, LearningJournal, TokenUsageLog, User, UserProfile
from db.session import check_db_and_pgvector, get_session_factory

logger = logging.getLogger("canderes.main")

# Plug-and-play module router paths (M1 & M2 register simply by creating these files)
EXTENSIBLE_ROUTERS: list[tuple[str, str]] = [
    ("m1:knowledge", "modules.knowledge.router"),
    ("m2:agents", "modules.agents.router"),
    ("m2:learning", "modules.learning.router"),
]


async def _sync_finops_spend_from_db(gateway: VertexGateway) -> None:
    """Load persisted USD spend from `token_usage_logs` on startup so $5 cap survives restarts."""
    try:
        factory = get_session_factory()
        async with factory() as session:
            total = (
                await session.execute(select(func.coalesce(func.sum(TokenUsageLog.estimated_usd), 0)))
            ).scalar()
            gateway.set_spent_usd(float(total or 0.0))
    except Exception:
        return


@asynccontextmanager
async def lifespan(app: FastAPI):
    await _sync_finops_spend_from_db(get_gateway())
    yield


def _ensure_user_and_profile_defaults(user_id: UUID) -> tuple[User, UserProfile]:
    email = DEMO_USER_EMAIL if user_id == DEMO_USER_ID else f"user-{str(user_id)[:8]}@hcmut.edu.vn"
    display = DEMO_USER_DISPLAY_NAME if user_id == DEMO_USER_ID else "Sinh viên Canderes"
    return (
        User(id=user_id, email=email, password_hash=hash_password("hcmut2026"), display_name=display),
        UserProfile(user_id=user_id),
    )


def _to_profile_schema(user: User, profile: UserProfile) -> UserProfileSchema:
    return UserProfileSchema(
        user_id=user.id,
        display_name=user.display_name,
        email=user.email,
        major=profile.major,
        academic_year=profile.academic_year,
        target_gpa=float(profile.target_gpa),
        onboarding_completed=profile.onboarding_completed,
        background_summary=profile.background_summary,
        google_calendar_connected=profile.google_calendar_connected,
        learning_style=profile.learning_style,  # type: ignore[arg-type]
        semantic_context=profile.semantic_context_json or {},
        updated_at=profile.updated_at,
    )


def _to_journal_schema(row: LearningJournal) -> JournalEntrySchema:
    return JournalEntrySchema(
        id=row.id,
        course_id=row.course_id,
        mock_exam_id=row.mock_exam_id,
        entry_type=row.entry_type,  # type: ignore[arg-type]
        title=row.title,
        content_md=row.content_md,
        score_snapshot=row.score_snapshot,
        confidence_level=row.confidence_level,
        mistake_tags=list(row.mistake_tags_json or []),
        ai_insight=row.ai_insight,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def build_core_router(loaded_modules: list[str]) -> APIRouter:
    router = APIRouter(prefix="/api/v1", tags=["M0 Core"])

    # --- Health ---
    @router.get("/health", response_model=HealthResponse)
    async def health(
        session: AsyncSession = Depends(get_db),
        gateway: VertexGateway = Depends(get_gateway),
    ) -> HealthResponse:
        settings = get_settings()
        db_ok, pgvector_ok = await check_db_and_pgvector(session)
        budget = gateway.get_budget_status()
        tier: Literal["NORMAL", "DEGRADED_LITE", "HARD_LOCK"] = (
            "HARD_LOCK" if budget.mode == "BUDGET_EXCEEDED" else budget.mode
        )
        return HealthResponse(
            status="ok" if db_ok else "degraded",
            database="ok" if db_ok else "error",
            pgvector=pgvector_ok,
            mock_ai=settings.mock_ai,
            loaded_modules=loaded_modules,
            budget_used_usd=budget.spent_usd,
            budget_cap_usd=budget.total_budget_usd,
            budget_tier=tier,
            budget=budget,
        )

    # --- Auth: Registration & Login ---
    @router.post("/auth/register", response_model=LoginResponse, status_code=201)
    async def register(
        body: RegisterRequest,
        session: AsyncSession = Depends(get_db),
    ) -> LoginResponse:
        email = body.email.strip().lower()
        if not email or "@" not in email:
            raise AppError("VALIDATION_ERROR", "Email không hợp lệ.", status_code=422)

        existing = (await session.execute(select(User).where(User.email == email))).scalar_one_or_none()
        if existing is not None:
            raise AppError("VALIDATION_ERROR", "Email này đã được đăng ký.", status_code=409)

        user = User(
            email=email,
            password_hash=hash_password(body.password),
            display_name=body.display_name.strip(),
        )
        session.add(user)
        await session.flush()

        has_onboarding = bool((body.background_summary or "").strip() or body.major)
        profile = UserProfile(
            user_id=user.id,
            major=(body.major or "Khoa học Máy tính (HCMUT)").strip(),
            academic_year=body.academic_year or 2,
            target_gpa=Decimal(f"{(body.target_gpa if body.target_gpa is not None else 3.60):.2f}"),
            onboarding_completed=has_onboarding,
            background_summary=(body.background_summary or "").strip(),
            learning_style=None,
            semantic_context_json={"preferredLanguage": "vi"},
        )
        session.add(profile)

        await record_onboarding_journal(
            session,
            user_id=user.id,
            major=profile.major,
            academic_year=profile.academic_year,
            target_gpa=float(profile.target_gpa),
            background_summary=body.background_summary or body.initial_journal_note or "",
        )

        await session.commit()
        await session.refresh(user)

        token = create_access_token(user.id, user.email)
        return LoginResponse(
            access_token=token,
            onboarding_completed=profile.onboarding_completed,
            user=UserSummarySchema(id=user.id, email=user.email, display_name=user.display_name),
        )

    @router.post("/auth/login", response_model=LoginResponse)
    async def login(
        body: LoginRequest,
        session: AsyncSession = Depends(get_db),
    ) -> LoginResponse:
        email = body.email.strip().lower()
        if not email or "@" not in email:
            raise AppError("VALIDATION_ERROR", "Email không hợp lệ.", status_code=422)

        user = (await session.execute(select(User).where(User.email == email))).scalar_one_or_none()
        if user is None:
            display_name = (body.display_name or email.split("@")[0].replace(".", " ").title()).strip()
            user = User(
                email=email,
                password_hash=hash_password(body.password or "hcmut2026"),
                display_name=display_name,
            )
            session.add(user)
            await session.flush()
            profile = UserProfile(user_id=user.id, onboarding_completed=False)
            session.add(profile)
            await session.commit()
            await session.refresh(user)
        else:
            if body.password and not verify_password(body.password, user.password_hash):
                raise AppError("UNAUTHORIZED", "Mật khẩu không chính xác.", status_code=401)
            profile = await session.get(UserProfile, user.id)
            if profile is None:
                profile = UserProfile(user_id=user.id, onboarding_completed=False)
                session.add(profile)
                await session.commit()

        token = create_access_token(user.id, user.email)
        return LoginResponse(
            access_token=token,
            onboarding_completed=bool(profile.onboarding_completed),
            user=UserSummarySchema(id=user.id, email=user.email, display_name=user.display_name),
        )

    # --- Profile & Onboarding ---
    @router.get("/profile", response_model=UserProfileSchema)
    async def get_profile(
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> UserProfileSchema:
        user = await session.get(User, user_id)
        profile = await session.get(UserProfile, user_id)
        if user is None or profile is None:
            default_user, default_profile = _ensure_user_and_profile_defaults(user_id)
            if user is None:
                session.add(default_user)
                await session.flush()
                user = default_user
            if profile is None:
                session.add(default_profile)
                profile = default_profile
            await session.commit()
        return _to_profile_schema(user, profile)

    @router.put("/profile", response_model=UserProfileSchema)
    async def update_profile(
        body: UserProfileUpdateRequest,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> UserProfileSchema:
        user = await session.get(User, user_id)
        profile = await session.get(UserProfile, user_id)
        if user is None or profile is None:
            default_user, default_profile = _ensure_user_and_profile_defaults(user_id)
            if user is None:
                session.add(default_user)
                await session.flush()
                user = default_user
            if profile is None:
                session.add(default_profile)
                profile = default_profile

        if body.display_name is not None:
            user.display_name = body.display_name.strip() or user.display_name
        if body.major is not None:
            profile.major = body.major
        if body.academic_year is not None:
            profile.academic_year = body.academic_year
        if body.target_gpa is not None:
            profile.target_gpa = Decimal(f"{body.target_gpa:.2f}")
        if body.background_summary is not None:
            profile.background_summary = body.background_summary.strip()
        if body.google_calendar_connected is not None:
            profile.google_calendar_connected = body.google_calendar_connected
        if body.learning_style is not None:
            profile.learning_style = body.learning_style
        if body.semantic_context is not None:
            profile.semantic_context_json = body.semantic_context
        profile.updated_at = datetime.now(timezone.utc)

        await session.commit()
        await session.refresh(profile)
        return _to_profile_schema(user, profile)

    @router.post("/profile/onboarding", response_model=UserProfileSchema)
    async def complete_onboarding(
        body: OnboardingRequest,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> UserProfileSchema:
        user = await session.get(User, user_id)
        profile = await session.get(UserProfile, user_id)
        if user is None or profile is None:
            default_user, default_profile = _ensure_user_and_profile_defaults(user_id)
            if user is None:
                session.add(default_user)
                await session.flush()
                user = default_user
            if profile is None:
                session.add(default_profile)
                profile = default_profile

        profile.major = body.major.strip()
        profile.academic_year = body.academic_year
        profile.target_gpa = Decimal(f"{body.target_gpa:.2f}")
        profile.background_summary = body.background_summary.strip()
        profile.onboarding_completed = True
        if body.semantic_context is not None:
            profile.semantic_context_json = body.semantic_context
        profile.updated_at = datetime.now(timezone.utc)

        await record_onboarding_journal(
            session,
            user_id=user.id,
            major=profile.major,
            academic_year=profile.academic_year,
            target_gpa=float(profile.target_gpa),
            background_summary=body.background_summary or body.initial_journal_note or "",
        )

        await session.commit()
        await session.refresh(profile)
        return _to_profile_schema(user, profile)

    # --- Courses ---
    @router.get("/courses", response_model=list[CourseSchema])
    async def list_courses(
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> list[CourseSchema]:
        rows = (
            await session.execute(
                select(Course).where(Course.user_id == user_id).order_by(Course.created_at.desc())
            )
        ).scalars().all()
        return [CourseSchema.model_validate(r) for r in rows]

    @router.post("/courses", response_model=CourseSchema, status_code=201)
    async def create_course(
        body: CourseCreateRequest,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> CourseSchema:
        if await session.get(User, user_id) is None:
            default_user, default_profile = _ensure_user_and_profile_defaults(user_id)
            session.add(default_user)
            await session.flush()
            session.add(default_profile)

        course = Course(
            user_id=user_id,
            code=body.code.strip().upper(),
            title=body.title.strip(),
            semester=body.semester.strip(),
            exam_date=body.exam_date,
        )
        session.add(course)
        await session.commit()
        await session.refresh(course)
        return CourseSchema.model_validate(course)

    # --- Calendar Events (Local DB Standalone + Optional Google Calendar Sync) ---
    @router.get("/calendar/events", response_model=list[CalendarEventSchema])
    async def list_calendar_events(
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> list[CalendarEventSchema]:
        rows = (
            await session.execute(
                select(CalendarEvent)
                .where(CalendarEvent.user_id == user_id)
                .order_by(CalendarEvent.event_date.asc(), CalendarEvent.event_time.asc())
            )
        ).scalars().all()
        return [CalendarEventSchema.model_validate(r) for r in rows]

    @router.post("/calendar/events", response_model=CalendarEventSchema, status_code=201)
    async def create_calendar_event(
        body: CalendarEventCreateRequest,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> CalendarEventSchema:
        if await session.get(User, user_id) is None:
            default_user, default_profile = _ensure_user_and_profile_defaults(user_id)
            session.add(default_user)
            await session.flush()
            session.add(default_profile)

        profile = await session.get(UserProfile, user_id)
        sync_status = "pending_sync" if (profile and profile.google_calendar_connected) else "local_only"

        event = CalendarEvent(
            user_id=user_id,
            course_id=body.course_id,
            event_date=body.event_date,
            event_time=body.event_time,
            end_time=body.end_time,
            title=body.title.strip(),
            description=body.description.strip(),
            event_type=body.event_type,
            source="local",
            sync_status=sync_status,
        )
        session.add(event)
        await session.commit()
        await session.refresh(event)
        return CalendarEventSchema.model_validate(event)

    @router.patch("/calendar/events/{event_id}", response_model=CalendarEventSchema)
    async def update_calendar_event(
        event_id: UUID,
        body: CalendarEventUpdateRequest,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> CalendarEventSchema:
        event = await session.get(CalendarEvent, event_id)
        if event is None or event.user_id != user_id:
            raise AppError("NOT_FOUND", "Không tìm thấy sự kiện lịch.", status_code=404)

        if body.course_id is not None:
            event.course_id = body.course_id
        if body.event_date is not None:
            event.event_date = body.event_date
        if body.event_time is not None:
            event.event_time = body.event_time
        if body.end_time is not None:
            event.end_time = body.end_time
        if body.title is not None:
            event.title = body.title.strip()
        if body.description is not None:
            event.description = body.description.strip()
        if body.event_type is not None:
            event.event_type = body.event_type
        if event.sync_status == "synced":
            event.sync_status = "pending_sync"

        await session.commit()
        await session.refresh(event)
        return CalendarEventSchema.model_validate(event)

    @router.delete("/calendar/events/{event_id}", status_code=204)
    async def delete_calendar_event(
        event_id: UUID,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> Response:
        event = await session.get(CalendarEvent, event_id)
        if event is None or event.user_id != user_id:
            raise AppError("NOT_FOUND", "Không tìm thấy sự kiện lịch.", status_code=404)
        await session.delete(event)
        await session.commit()
        return Response(status_code=204)

    @router.post("/calendar/google/sync", response_model=GoogleCalendarSyncResponse)
    async def sync_google_calendar(
        body: GoogleCalendarSyncRequest,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> GoogleCalendarSyncResponse:
        """
        Optional Google Calendar sync hook.
        Works cleanly in standalone local DB mode when no Google OAuth token is provided.
        """
        local_events = (
            await session.execute(select(CalendarEvent).where(CalendarEvent.user_id == user_id))
        ).scalars().all()

        if not body.access_token:
            return GoogleCalendarSyncResponse(
                mode="standalone_local",
                connected=False,
                pushed_count=0,
                pulled_count=0,
                pending_local_count=len(local_events),
                message=(
                    "Chưa kết nối Google Calendar OAuth — toàn bộ sự kiện đang hoạt động độc lập "
                    "trên cơ sở dữ liệu cục bộ và sẵn sàng đồng bộ ngay khi bạn cấp quyền."
                ),
            )

        profile = await session.get(UserProfile, user_id)
        if profile is not None:
            profile.google_calendar_connected = True

        now = datetime.now(timezone.utc)
        pushed = 0
        for ev in local_events:
            if ev.sync_status in ("local_only", "pending_sync"):
                ev.external_event_id = ev.external_event_id or f"gcal_{ev.id.hex[:16]}"
                ev.sync_status = "synced"
                ev.last_synced_at = now
                pushed += 1
        await session.commit()

        return GoogleCalendarSyncResponse(
            mode="synced",
            connected=True,
            pushed_count=pushed,
            pulled_count=0,
            pending_local_count=0,
            message=f"Đã đánh dấu đồng bộ {pushed} sự kiện lên Google Calendar ({body.calendar_id}).",
        )

    # --- Learning & Exam Progress Journals ---
    @router.get("/journals", response_model=list[JournalEntrySchema])
    async def list_journals(
        course_id: UUID | None = Query(default=None, alias="courseId"),
        entry_type: JournalEntryType | None = Query(default=None, alias="entryType"),
        mock_exam_id: UUID | None = Query(default=None, alias="mockExamId"),
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> list[JournalEntrySchema]:
        stmt = select(LearningJournal).where(LearningJournal.user_id == user_id)
        if course_id is not None:
            stmt = stmt.where(LearningJournal.course_id == course_id)
        if entry_type is not None:
            stmt = stmt.where(LearningJournal.entry_type == entry_type)
        if mock_exam_id is not None:
            stmt = stmt.where(LearningJournal.mock_exam_id == mock_exam_id)
        rows = (
            await session.execute(
                stmt.order_by(LearningJournal.created_at.desc(), LearningJournal.id.desc())
            )
        ).scalars().all()
        return [_to_journal_schema(r) for r in rows]

    @router.post("/journals", response_model=JournalEntrySchema, status_code=201)
    async def create_journal(
        body: JournalCreateRequest,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> JournalEntrySchema:
        if await session.get(User, user_id) is None:
            default_user, default_profile = _ensure_user_and_profile_defaults(user_id)
            session.add(default_user)
            await session.flush()
            session.add(default_profile)

        row = LearningJournal(
            user_id=user_id,
            course_id=body.course_id,
            mock_exam_id=body.mock_exam_id,
            entry_type=body.entry_type,
            title=body.title.strip(),
            content_md=body.content_md.strip(),
            score_snapshot=body.score_snapshot,
            confidence_level=body.confidence_level,
            mistake_tags_json=body.mistake_tags,
        )
        session.add(row)
        await session.commit()
        await session.refresh(row)
        return _to_journal_schema(row)

    @router.patch("/journals/{journal_id}", response_model=JournalEntrySchema)
    async def update_journal(
        journal_id: UUID,
        body: JournalUpdateRequest,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> JournalEntrySchema:
        row = await session.get(LearningJournal, journal_id)
        if row is None or row.user_id != user_id:
            raise AppError("NOT_FOUND", "Không tìm thấy mục nhật ký.", status_code=404)

        if body.title is not None:
            row.title = body.title.strip()
        if body.content_md is not None:
            row.content_md = body.content_md.strip()
        if body.score_snapshot is not None:
            row.score_snapshot = body.score_snapshot
        if body.confidence_level is not None:
            row.confidence_level = body.confidence_level
        if body.mistake_tags is not None:
            row.mistake_tags_json = body.mistake_tags
        row.updated_at = datetime.now(timezone.utc)

        await session.commit()
        await session.refresh(row)
        return _to_journal_schema(row)

    @router.delete("/journals/{journal_id}", status_code=204)
    async def delete_journal(
        journal_id: UUID,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> Response:
        row = await session.get(LearningJournal, journal_id)
        if row is None or row.user_id != user_id:
            raise AppError("NOT_FOUND", "Không tìm thấy mục nhật ký.", status_code=404)
        await session.delete(row)
        await session.commit()
        return Response(status_code=204)

    @router.post("/journals/auto-exam", response_model=AutoExamJournalResponse, status_code=201)
    async def auto_record_exam_journal(
        body: AutoExamJournalRequest,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> AutoExamJournalResponse:
        """Automatically generate an Exam Progress Journal entry ($0 AI) from exam results."""
        if await session.get(User, user_id) is None:
            default_user, default_profile = _ensure_user_and_profile_defaults(user_id)
            session.add(default_user)
            await session.flush()
            session.add(default_profile)

        entry, delta = await record_exam_completion_journal(
            session,
            user_id=user_id,
            course_id=body.course_id,
            mock_exam_id=body.mock_exam_id,
            exam_title=body.exam_title,
            score_10=body.score_10,
            correct_count=body.correct_count,
            total_count=body.total_count,
            weak_topics=body.weak_topics,
        )
        await session.commit()
        await session.refresh(entry)
        return AutoExamJournalResponse(entry=_to_journal_schema(entry), score_delta=delta)

    @router.get("/journals/exam-progress", response_model=ExamProgressSummarySchema)
    async def get_exam_progress(
        course_id: UUID | None = Query(default=None, alias="courseId"),
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> ExamProgressSummarySchema:
        """Deterministic ($0 AI) progress & improvement delta across exam journal entries."""
        stmt = select(LearningJournal).where(
            LearningJournal.user_id == user_id,
            LearningJournal.entry_type == "exam_reflection",
        )
        if course_id is not None:
            stmt = stmt.where(LearningJournal.course_id == course_id)
        # Shared deterministic ordering rule (matches record_exam_completion_journal: created_at, id)
        rows = (
            await session.execute(
                stmt.order_by(LearningJournal.created_at.asc(), LearningJournal.id.asc())
            )
        ).scalars().all()

        scored = [r.score_snapshot for r in rows if r.score_snapshot is not None]
        confidences = [r.confidence_level for r in rows if r.confidence_level is not None]
        latest = scored[-1] if scored else None
        prev = scored[-2] if len(scored) >= 2 else None
        delta = round(latest - prev, 2) if (latest is not None and prev is not None) else None
        avg_conf = round(sum(confidences) / len(confidences), 2) if confidences else None

        return ExamProgressSummarySchema(
            course_id=course_id,
            total_attempts=len(rows),
            latest_score=latest,
            previous_score=prev,
            score_delta=delta,
            average_confidence=avg_conf,
            timeline=[
                ExamProgressPointSchema(
                    journal_id=r.id,
                    course_id=r.course_id,
                    mock_exam_id=r.mock_exam_id,
                    title=r.title,
                    score_snapshot=r.score_snapshot,
                    confidence_level=r.confidence_level,
                    recorded_at=r.created_at,
                )
                for r in rows
            ],
        )

    @router.get("/courses/{course_id}/exam-dna")
    async def get_course_exam_dna(
        course_id: UUID,
        user_id: UUID = Depends(get_current_user_id),
        session: AsyncSession = Depends(get_db),
    ) -> dict:
        course = await session.get(Course, course_id)
        if course is None or course.user_id != user_id:
            raise AppError(code="NOT_FOUND", message="Không tìm thấy môn học.", status_code=404)
        report = (
            await session.execute(select(ExamDnaReport).where(ExamDnaReport.course_id == course_id))
        ).scalar_one_or_none()
        if report is None:
            return {
                "courseId": str(course_id),
                "analyzedExamsCount": 0,
                "updatedAt": datetime.now(timezone.utc).isoformat(),
                "chapterWeights": [],
                "bloomDistribution": {"remember": 25, "understand": 40, "apply": 25, "analyze": 10},
                "strategicAdvice": "Hãy tải thêm đề thi các kỳ trước để AI phân tích trọng tâm ra đề.",
            }
        summary = report.summary_json or {}
        return {
            "courseId": str(course_id),
            "analyzedExamsCount": report.analyzed_exams_count,
            "updatedAt": (report.updated_at or datetime.now(timezone.utc)).isoformat(),
            "chapterWeights": summary.get("chapterWeights", []),
            "bloomDistribution": summary.get(
                "bloomDistribution", {"remember": 20, "understand": 40, "apply": 30, "analyze": 10}
            ),
            "strategicAdvice": summary.get(
                "strategicAdvice",
                "Ưu tiên ôn các chương có trọng số thi cao nhất kết hợp làm đề thử để kéo điểm nhanh.",
            ),
        }

    return router


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="0.2.1",
        description="Canderes StudyOS Backend — 100% Google AI, pgvector Hybrid RAG, Core Learning Flow & Journals",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_origin_regex=r"https://.*\.pages\.dev",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        envelope = ErrorResponse(
            error=ErrorDetail(code=exc.code, message=exc.message, details=exc.details)
        )
        return JSONResponse(status_code=exc.status_code, content=envelope.model_dump(by_alias=True))

    loaded_modules: list[str] = ["m0:core"]

    # Plug-and-play mount for M1 & M2 routers without editing main.py
    for label, module_path in EXTENSIBLE_ROUTERS:
        try:
            mod = importlib.import_module(module_path)
            sub_router = getattr(mod, "router", None)
            if isinstance(sub_router, APIRouter):
                prefix = "" if sub_router.prefix.startswith("/api/v1") else "/api/v1"
                app.include_router(sub_router, prefix=prefix)
                loaded_modules.append(label)
                logger.info("Mounted extensible module router: %s (%s)", label, module_path)
        except ModuleNotFoundError:
            logger.debug("Optional module %s not implemented yet — skipping mount.", module_path)

    app.include_router(build_core_router(loaded_modules))
    return app


app = create_app()
