"""Add learning_journals table, onboarding context on user_profiles, and Google Calendar sync fields.

Revision ID: 0002_journals_onboarding_sync
Revises: 0001_initial_schema
Create Date: 2026-12-05
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0002_journals_onboarding_sync"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. user_profiles: onboarding context & remove strict learning_style tag requirement
    op.alter_column("user_profiles", "learning_style", existing_type=sa.Text(), nullable=True)
    op.add_column(
        "user_profiles",
        sa.Column("onboarding_completed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.add_column(
        "user_profiles",
        sa.Column("background_summary", sa.Text(), nullable=False, server_default=""),
    )
    op.add_column(
        "user_profiles",
        sa.Column("google_calendar_connected", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )

    # 2. calendar_events: standalone DB fields + optional Google Calendar 2-way sync metadata
    op.drop_constraint("ck_calendar_events_type", "calendar_events", type_="check")
    op.create_check_constraint(
        "ck_calendar_events_type",
        "calendar_events",
        "event_type IN ('exam','deadline','lab','study','personal')",
    )
    op.add_column("calendar_events", sa.Column("end_time", sa.Text(), nullable=True))
    op.add_column("calendar_events", sa.Column("description", sa.Text(), nullable=False, server_default=""))
    op.add_column("calendar_events", sa.Column("source", sa.Text(), nullable=False, server_default="local"))
    op.add_column("calendar_events", sa.Column("external_event_id", sa.Text(), nullable=True))
    op.add_column(
        "calendar_events",
        sa.Column("sync_status", sa.Text(), nullable=False, server_default="local_only"),
    )
    op.add_column("calendar_events", sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True))
    op.create_check_constraint(
        "ck_calendar_events_source",
        "calendar_events",
        "source IN ('local','google_calendar')",
    )
    op.create_check_constraint(
        "ck_calendar_events_sync_status",
        "calendar_events",
        "sync_status IN ('local_only','synced','pending_sync','sync_error')",
    )
    op.create_index("ix_calendar_events_external_id", "calendar_events", ["external_event_id"])

    # 3. learning_journals: Exam progress journal + User onboarding/study reflections
    op.create_table(
        "learning_journals",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("mock_exam_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("mock_exams.id", ondelete="SET NULL"), nullable=True),
        sa.Column("entry_type", sa.Text(), nullable=False, server_default="study_reflection"),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("content_md", sa.Text(), nullable=False, server_default=""),
        sa.Column("score_snapshot", sa.Float(), nullable=True),
        sa.Column("confidence_level", sa.Integer(), nullable=True),
        sa.Column("mistake_tags_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("ai_insight", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint(
            "entry_type IN ('exam_reflection','study_reflection','onboarding_baseline','milestone')",
            name="ck_learning_journals_entry_type",
        ),
        sa.CheckConstraint(
            "confidence_level IS NULL OR (confidence_level >= 1 AND confidence_level <= 5)",
            name="ck_learning_journals_confidence",
        ),
    )
    op.create_index("ix_learning_journals_user_created", "learning_journals", ["user_id", "created_at"])
    op.create_index("ix_learning_journals_course_id", "learning_journals", ["course_id"])


def downgrade() -> None:
    op.drop_table("learning_journals")
    op.drop_index("ix_calendar_events_external_id", table_name="calendar_events")
    op.drop_constraint("ck_calendar_events_sync_status", "calendar_events", type_="check")
    op.drop_constraint("ck_calendar_events_source", "calendar_events", type_="check")
    op.drop_column("calendar_events", "last_synced_at")
    op.drop_column("calendar_events", "sync_status")
    op.drop_column("calendar_events", "external_event_id")
    op.drop_column("calendar_events", "source")
    op.drop_column("calendar_events", "description")
    op.drop_column("calendar_events", "end_time")
    op.drop_constraint("ck_calendar_events_type", "calendar_events", type_="check")
    op.create_check_constraint(
        "ck_calendar_events_type",
        "calendar_events",
        "event_type IN ('exam','deadline','lab','study')",
    )
    op.drop_column("user_profiles", "google_calendar_connected")
    op.drop_column("user_profiles", "background_summary")
    op.drop_column("user_profiles", "onboarding_completed")
    op.alter_column("user_profiles", "learning_style", existing_type=sa.Text(), nullable=False)
