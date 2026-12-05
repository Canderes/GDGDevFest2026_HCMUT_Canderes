"""Idempotent HCMUT demo database seed (demo_user, profile, 2 courses, calendar events, starter nodes)."""

from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.auth import DEMO_USER_DISPLAY_NAME, DEMO_USER_EMAIL, DEMO_USER_ID, hash_password
from db.models import (
    Base,
    CalendarEvent,
    ConceptEdge,
    ConceptNode,
    Course,
    LearningJournal,
    StudySchedule,
    User,
    UserProfile,
)
from db.session import get_engine, get_session_factory

COURSE_DSA_ID = UUID("10000000-0000-4000-8000-000000000001")
COURSE_CALC_ID = UUID("10000000-0000-4000-8000-000000000002")


async def seed_demo_data(session: AsyncSession) -> None:
    """Safely seed HCMUT demo data without duplicating rows on repeated runs."""
    user = await session.get(User, DEMO_USER_ID)
    if user is None:
        session.add(
            User(
                id=DEMO_USER_ID,
                email=DEMO_USER_EMAIL,
                password_hash=hash_password("hcmut2026"),
                display_name=DEMO_USER_DISPLAY_NAME,
            )
        )
        await session.flush()

    profile = await session.get(UserProfile, DEMO_USER_ID)
    if profile is None:
        session.add(
            UserProfile(
                user_id=DEMO_USER_ID,
                major="Khoa học Máy tính (HCMUT)",
                academic_year=2,
                learning_style=None,
                target_gpa=Decimal("3.65"),
                onboarding_completed=True,
                background_summary=(
                    "Sinh viên năm 2 KHMT HCMUT, tập trung kéo điểm môn CO2003 (Cấu trúc Dữ liệu) "
                    "và giữ tiến độ ôn đều mỗi tối 21h–23h."
                ),
                google_calendar_connected=False,
                semantic_context_json={
                    "preferredLanguage": "vi",
                    "studyNotes": "Thích học qua ví dụ thực tế và rút kinh nghiệm sau từng lần giải đề.",
                },
            )
        )

    today = date.today()
    courses_seed = [
        (COURSE_DSA_ID, "CO2003", "Cấu trúc Dữ liệu & Giải thuật", "HK261", today + timedelta(days=9)),
        (COURSE_CALC_ID, "MT1003", "Giải tích 1", "HK261", today + timedelta(days=16)),
    ]
    for cid, code, title, semester, exam_dt in courses_seed:
        if await session.get(Course, cid) is None:
            session.add(
                Course(
                    id=cid,
                    user_id=DEMO_USER_ID,
                    code=code,
                    title=title,
                    semester=semester,
                    exam_date=exam_dt,
                )
            )
    await session.flush()

    existing_events = (
        await session.execute(select(CalendarEvent).where(CalendarEvent.user_id == DEMO_USER_ID))
    ).scalars().first()
    if existing_events is None:
        session.add_all(
            [
                CalendarEvent(
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_DSA_ID,
                    event_date=today + timedelta(days=2),
                    event_time="09:00",
                    title="Lab 4 — Cài đặt cây AVL & Phép quay",
                    event_type="lab",
                ),
                CalendarEvent(
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_DSA_ID,
                    event_date=today + timedelta(days=9),
                    event_time="07:30",
                    title="Thi Giữa kỳ CO2003 — Cây tìm kiếm & Đồ thị",
                    event_type="exam",
                ),
                CalendarEvent(
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_CALC_ID,
                    event_date=today + timedelta(days=5),
                    event_time="23:59",
                    title="Deadline BTL Giải tích 1 — Chuỗi số",
                    event_type="deadline",
                ),
            ]
        )

    existing_nodes = (
        await session.execute(select(ConceptNode).where(ConceptNode.course_id == COURSE_DSA_ID))
    ).scalars().first()
    if existing_nodes is None:
        n_bst = ConceptNode(
            course_id=COURSE_DSA_ID,
            concept_key="bst_fundamentals",
            label="Cây nhị phân tìm kiếm (BST)",
            summary="Tính chất thứ tự trái < gốc < phải và thao tác tìm kiếm/chèn/xóa.",
            chapter="Chương 4: Cây",
            exam_weight=0.22,
            is_exam_hotspot=False,
            pos_x=100.0,
            pos_y=120.0,
        )
        n_avl = ConceptNode(
            course_id=COURSE_DSA_ID,
            concept_key="avl_rotations",
            label="Cây AVL & 4 Phép quay cân bằng",
            summary="Hệ số cân bằng BF ∈ {-1, 0, 1} và 4 phép quay LL, RR, LR, RL.",
            chapter="Chương 5: Cây cân bằng",
            exam_weight=0.41,
            is_exam_hotspot=True,
            pos_x=420.0,
            pos_y=120.0,
        )
        session.add_all([n_bst, n_avl])
        await session.flush()
        session.add(
            ConceptEdge(
                course_id=COURSE_DSA_ID,
                source_node_id=n_bst.id,
                target_node_id=n_avl.id,
                edge_type="PREREQUISITE",
                weight=1.0,
            )
        )

    existing_calc_nodes = (
        await session.execute(select(ConceptNode).where(ConceptNode.course_id == COURSE_CALC_ID))
    ).scalars().first()
    if existing_calc_nodes is None:
        n_taylor = ConceptNode(
            course_id=COURSE_CALC_ID,
            concept_key="taylor_maclaurin_expansion",
            label="Khai triển Taylor & Maclaurin",
            summary="Xấp xỉ hàm khả vi bằng đa thức Taylor và ước lượng phần dư Peano/Lagrange.",
            chapter="Chương 2: Đạo hàm & Vi phân",
            exam_weight=0.35,
            is_exam_hotspot=True,
            pos_x=100.0,
            pos_y=120.0,
        )
        n_improper = ConceptNode(
            course_id=COURSE_CALC_ID,
            concept_key="improper_integrals_type2",
            label="Tích phân Suy rộng loại 1 & loại 2",
            summary="Khảo sát sự hội tụ bằng tiêu chuẩn so sánh và tính giá trị tích phân suy rộng.",
            chapter="Chương 4: Tích phân",
            exam_weight=0.40,
            is_exam_hotspot=True,
            pos_x=420.0,
            pos_y=120.0,
        )
        session.add_all([n_taylor, n_improper])
        await session.flush()
        session.add(
            ConceptEdge(
                course_id=COURSE_CALC_ID,
                source_node_id=n_taylor.id,
                target_node_id=n_improper.id,
                edge_type="PREREQUISITE",
                weight=1.0,
            )
        )
        await session.flush()

    # Seed starter Study Schedules linked to real concept_nodes (keep user_concept_mastery clean at 0.0 until practiced)
    dsa_nodes = (
        await session.execute(select(ConceptNode).where(ConceptNode.course_id == COURSE_DSA_ID))
    ).scalars().all()
    calc_nodes = (
        await session.execute(select(ConceptNode).where(ConceptNode.course_id == COURSE_CALC_ID))
    ).scalars().all()

    existing_sched = (
        await session.execute(select(StudySchedule).where(StudySchedule.user_id == DEMO_USER_ID))
    ).scalars().first()
    if existing_sched is None:
        dsa_ids = [n.id for n in dsa_nodes]
        calc_ids = [n.id for n in calc_nodes]
        session.add_all(
            [
                StudySchedule(
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_DSA_ID,
                    concept_node_ids=dsa_ids,
                    title="Ôn trọng tâm CO2003: Cây BST & 4 Phép quay AVL",
                    scheduled_date=today + timedelta(days=1),
                    duration_minutes=45,
                    priority_score=0.89,
                    status="PLANNED",
                ),
                StudySchedule(
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_CALC_ID,
                    concept_node_ids=calc_ids,
                    title="Ôn trọng tâm MT1003: Khai triển Taylor & Tích phân Suy rộng",
                    scheduled_date=today + timedelta(days=2),
                    duration_minutes=40,
                    priority_score=0.74,
                    status="PLANNED",
                ),
            ]
        )

    existing_journals = (
        await session.execute(select(LearningJournal).where(LearningJournal.user_id == DEMO_USER_ID))
    ).scalars().first()
    if existing_journals is None:
        now = datetime.now(timezone.utc)
        session.add_all(
            [
                LearningJournal(
                    user_id=DEMO_USER_ID,
                    course_id=None,
                    entry_type="onboarding_baseline",
                    title="Mục tiêu học kỳ HK261",
                    content_md=(
                        "Mục tiêu chính là nắm chắc Cây cân bằng & Đồ thị môn CO2003 để đạt >= 8.5 giữa kỳ, "
                        "đồng thời duy trì lịch tự học ổn định không dồn bài sát ngày thi."
                    ),
                    confidence_level=3,
                    created_at=now - timedelta(days=3),
                    updated_at=now - timedelta(days=3),
                ),
                LearningJournal(
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_DSA_ID,
                    entry_type="exam_reflection",
                    title="Nhật ký giải đề thử GK CO2003 — Lần 1",
                    content_md="Đúng tốt phần BST nhưng còn nhầm thứ tự phép quay kép LR/RL trên cây AVL.",
                    score_snapshot=6.5,
                    confidence_level=3,
                    mistake_tags_json=["AVL_LR_RL", "time_management"],
                    created_at=now - timedelta(days=2),
                    updated_at=now - timedelta(days=2),
                ),
                LearningJournal(
                    user_id=DEMO_USER_ID,
                    course_id=COURSE_DSA_ID,
                    entry_type="exam_reflection",
                    title="Nhật ký giải đề thử GK CO2003 — Lần 2",
                    content_md="Đã vẽ nháp hệ số cân bằng trước khi xoay nên không còn nhầm LR/RL, tăng tốc độ giải.",
                    score_snapshot=8.2,
                    confidence_level=4,
                    mistake_tags_json=["edge_case_delete"],
                    created_at=now - timedelta(days=1),
                    updated_at=now - timedelta(days=1),
                ),
            ]
        )

    await session.commit()


async def _main() -> None:
    from core.config import get_settings

    if get_settings().database_url.startswith("sqlite"):
        engine = get_engine()
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    factory = get_session_factory()
    async with factory() as session:
        await seed_demo_data(session)
    print("Seeded HCMUT demo data successfully.")


if __name__ == "__main__":
    asyncio.run(_main())
