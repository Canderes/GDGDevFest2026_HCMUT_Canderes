"""
Canderes StudyOS FastAPI Entrypoint (M0 Core + Auto-Discovery for M1 & M2 Modules).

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
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, Request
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
from core.schemas import (
    AppError,
    CalendarEventCreateRequest,
    CalendarEventSchema,
    CourseCreateRequest,
    CourseSchema,
    ErrorDetail,
    ErrorResponse,
    HealthResponse,
    LoginRequest,
    LoginResponse,
    UserProfileSchema,
    UserProfileUpdateRequest,
    UserSummarySchema,
)
from core.vertex_gateway import VertexGateway
from db.models import CalendarEvent, Course, TokenUsageLog, User, UserProfile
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
            total = (await session.execute(select(func.coalesce(func.sum(TokenUsageLog.estimated_usd), 0)))).scalar()
            gateway.set_spent_usd(float(total or 0.0))
    except Exception:
        # DB may not be migrated yet during first boot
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


def build_core_router(loaded_modules: list[str]) -> APIRouter:
    router = APIRouter(prefix="/api/v1", tags=["M0 Core"])

    @router.get("/health", response_model=HealthResponse)
    async def health(
        session: AsyncSession = Depends(get_db),
        gateway: VertexGateway = Depends(get_gateway),
    ) -> HealthResponse:
        settings = get_settings()
        db_ok, pgvector_ok = await check_db_and_pgvector(session)
        return HealthResponse(
            status="ok" if db_ok else "degraded",
            database="ok" if db_ok else "error",
            pgvector=pgvector_ok,
            mock_ai=settings.mock_ai,
            loaded_modules=loaded_modules,
            budget=gateway.get_budget_status(),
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
            # Hackathon-friendly auto-provisioning for quick demo login
            display_name = (body.display_name or email.split("@")[0].replace(".", " ").title()).strip()
            user = User(
                email=email,
                password_hash=hash_password(body.password or "hcmut2026"),
                display_name=display_name,
            )
            session.add(user)
            await session.flush()
            session.add(UserProfile(user_id=user.id))
            await session.commit()
            await session.refresh(user)
        elif body.password and not verify_password(body.password, user.password_hash):
            raise AppError("UNAUTHORIZED", "Mật khẩu không chính xác.", status_code=401)

        token = create_access_token(user.id, user.email)
        return LoginResponse(
            access_token=token,
            user=UserSummarySchema(id=user.id, email=user.email, display_name=user.display_name),
        )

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

        return UserProfileSchema(
            user_id=user.id,
            display_name=user.display_name,
            email=user.email,
            major=profile.major,
            academic_year=profile.academic_year,
            learning_style=profile.learning_style,  # type: ignore[arg-type]
            target_gpa=float(profile.target_gpa),
            semantic_context=profile.semantic_context_json or {},
            updated_at=profile.updated_at,
        )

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
        if body.learning_style is not None:
            profile.learning_style = body.learning_style
        if body.target_gpa is not None:
            profile.target_gpa = Decimal(f"{body.target_gpa:.2f}")
        if body.semantic_context is not None:
            profile.semantic_context_json = body.semantic_context
        profile.updated_at = datetime.now(timezone.utc)

        await session.commit()
        await session.refresh(profile)
        return UserProfileSchema(
            user_id=user.id,
            display_name=user.display_name,
            email=user.email,
            major=profile.major,
            academic_year=profile.academic_year,
            learning_style=profile.learning_style,  # type: ignore[arg-type]
            target_gpa=float(profile.target_gpa),
            semantic_context=profile.semantic_context_json or {},
            updated_at=profile.updated_at,
        )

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

        event = CalendarEvent(
            user_id=user_id,
            course_id=body.course_id,
            event_date=body.event_date,
            event_time=body.event_time,
            title=body.title.strip(),
            event_type=body.event_type,
        )
        session.add(event)
        await session.commit()
        await session.refresh(event)
        return CalendarEventSchema.model_validate(event)

    return router


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="0.2.0",
        description="Canderes StudyOS Backend — 100% Google AI, pgvector Hybrid RAG, SOTA Learning Engine",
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
