"""Initial schema: 18 table groups + pgvector HNSW + Vietnamese unaccent GIN.

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-05
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects import postgresql

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Required PostgreSQL extensions + immutable_unaccent helper for generated TSVECTOR
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    op.execute(
        """
        CREATE OR REPLACE FUNCTION immutable_unaccent(text)
        RETURNS text
        LANGUAGE sql
        IMMUTABLE PARALLEL SAFE STRICT
        AS $$
          SELECT public.unaccent('public.unaccent', $1)
        $$;
        """
    )

    # 2. Group A — Auth, Profiles, Courses, Calendar Events
    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.Text(), nullable=False, unique=True),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("display_name", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "user_profiles",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("major", sa.Text(), nullable=False, server_default="Khoa học Máy tính (HCMUT)"),
        sa.Column("academic_year", sa.Integer(), nullable=False, server_default="2"),
        sa.Column("learning_style", sa.Text(), nullable=False, server_default="visual_examples"),
        sa.Column("target_gpa", sa.Numeric(3, 2), nullable=False, server_default="3.60"),
        sa.Column("semantic_context_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "courses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("semester", sa.Text(), nullable=False, server_default="HK261"),
        sa.Column("exam_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_courses_user_id", "courses", ["user_id"])

    op.create_table(
        "calendar_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("event_date", sa.Date(), nullable=False),
        sa.Column("event_time", sa.Text(), nullable=False, server_default="08:00"),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("event_type", sa.Text(), nullable=False, server_default="study"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("event_type IN ('exam','deadline','lab','study')", name="ck_calendar_events_type"),
    )
    op.create_index("ix_calendar_events_user_date", "calendar_events", ["user_id", "event_date"])

    # 3. Group B — Documents, Hybrid RAG Chunks, Graph & Exam DNA
    op.create_table(
        "documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("doc_type", sa.Text(), nullable=False),
        sa.Column("filename", sa.Text(), nullable=False),
        sa.Column("storage_uri", sa.Text(), nullable=False),
        sa.Column("sha256_hash", sa.Text(), nullable=False),
        sa.Column("page_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.Text(), nullable=False, server_default="UPLOADED"),
        sa.Column("failed_step", sa.Text(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("course_id", "sha256_hash", name="uq_documents_course_sha256"),
        sa.CheckConstraint("doc_type IN ('slides','curr','exam')", name="ck_documents_doc_type"),
        sa.CheckConstraint(
            "status IN ('UPLOADED','PARSING_PAGES','EMBEDDING_CHUNKS','EXTRACTING_GRAPH','READY','FAILED')",
            name="ck_documents_status",
        ),
    )

    op.create_table(
        "document_chunks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("document_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("documents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("page_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("section_title", sa.Text(), nullable=False, server_default=""),
        sa.Column("contextual_prefix", sa.Text(), nullable=False, server_default=""),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(768), nullable=True),
    )
    # Add generated TSVECTOR column for Vietnamese unaccent FTS + GIN & HNSW indexes
    op.execute(
        """
        ALTER TABLE document_chunks
        ADD COLUMN content_tsv tsvector GENERATED ALWAYS AS (
            to_tsvector(
                'simple',
                immutable_unaccent(coalesce(section_title, '') || ' ' || coalesce(contextual_prefix, '') || ' ' || coalesce(content, ''))
            )
        ) STORED;
        """
    )
    op.create_index("ix_document_chunks_course_id", "document_chunks", ["course_id"])
    op.execute("CREATE INDEX ix_document_chunks_content_tsv ON document_chunks USING GIN (content_tsv)")
    op.execute(
        "CREATE INDEX ix_document_chunks_embedding_hnsw ON document_chunks USING hnsw (embedding vector_cosine_ops)"
    )

    op.create_table(
        "concept_nodes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("concept_key", sa.Text(), nullable=False),
        sa.Column("label", sa.Text(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False, server_default=""),
        sa.Column("chapter", sa.Text(), nullable=False, server_default=""),
        sa.Column("exam_weight", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("is_exam_hotspot", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("source_citations_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("pos_x", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("pos_y", sa.Float(), nullable=False, server_default="0.0"),
        sa.UniqueConstraint("course_id", "concept_key", name="uq_concept_nodes_course_key"),
    )

    op.create_table(
        "concept_edges",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("source_node_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("concept_nodes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("target_node_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("concept_nodes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("edge_type", sa.Text(), nullable=False, server_default="PREREQUISITE"),
        sa.Column("weight", sa.Float(), nullable=False, server_default="1.0"),
        sa.CheckConstraint("edge_type IN ('PREREQUISITE','PART_OF','RELATED')", name="ck_concept_edges_type"),
    )

    op.create_table(
        "exam_dna_reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("analyzed_exams_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("summary_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # 4. Group C — Mastery, Lessons, Flashcards, Mock Exams, Schedules, Gamification, Chat, Proposals, FinOps
    op.create_table(
        "user_concept_mastery",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("concept_node_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("concept_nodes.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("mastery_score", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("attempts_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_practiced_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "concept_lessons",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("concept_node_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("concept_nodes.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("lesson_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("quiz_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("citation", sa.Text(), nullable=False, server_default=""),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "flashcards",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("concept_node_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("concept_nodes.id", ondelete="SET NULL"), nullable=True),
        sa.Column("front", sa.Text(), nullable=False),
        sa.Column("back", sa.Text(), nullable=False),
        sa.Column("citation", sa.Text(), nullable=True),
        sa.Column("fsrs_state_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_flashcards_user_due", "flashcards", ["user_id", "due_at"])

    op.create_table(
        "mock_exams",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("period", sa.Text(), nullable=False, server_default="midterm"),
        sa.Column("difficulty", sa.Text(), nullable=False, server_default="sample_match"),
        sa.Column("based_on_sample", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("sample_source", sa.Text(), nullable=True),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("question_count", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("duration_minutes", sa.Integer(), nullable=False, server_default="45"),
        sa.Column("questions_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("answers_json", postgresql.JSONB(), nullable=True),
        sa.Column("flagged_ids", postgresql.ARRAY(sa.Text()), nullable=False, server_default=sa.text("'{}'")),
        sa.Column("score", sa.Float(), nullable=True),
        sa.Column("status", sa.Text(), nullable=False, server_default="READY"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("period IN ('midterm','final')", name="ck_mock_exams_period"),
        sa.CheckConstraint("difficulty IN ('basic','sample_match','hard','weak_focus')", name="ck_mock_exams_difficulty"),
        sa.CheckConstraint("status IN ('READY','SUBMITTED')", name="ck_mock_exams_status"),
    )

    op.create_table(
        "study_schedules",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("concept_node_ids", postgresql.ARRAY(postgresql.UUID(as_uuid=True)), nullable=False, server_default=sa.text("'{}'")),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("scheduled_date", sa.Date(), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False, server_default="45"),
        sa.Column("priority_score", sa.Float(), nullable=False, server_default="0.5"),
        sa.Column("status", sa.Text(), nullable=False, server_default="PLANNED"),
        sa.Column("proposal_id", sa.Text(), unique=True, nullable=True),
        sa.CheckConstraint("status IN ('PLANNED','IN_PROGRESS','DONE','SKIPPED')", name="ck_study_schedules_status"),
    )

    op.create_table(
        "user_daily_activity",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("activity_date", sa.Date(), primary_key=True),
        sa.Column("focus_minutes", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("recall_completed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tasks_completed", sa.Integer(), nullable=False, server_default="0"),
    )

    op.create_table(
        "chat_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("channel", sa.Text(), nullable=False, server_default="agent_orb"),
        sa.Column("title", sa.Text(), nullable=False, server_default="Phiên học mới"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("channel IN ('agent_orb','qna','lesson')", name="ck_chat_sessions_channel"),
    )

    op.create_table(
        "chat_messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("session_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.Text(), nullable=False),
        sa.Column("content_md", sa.Text(), nullable=False),
        sa.Column("ui_actions_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("citations_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("role IN ('user','assistant')", name="ck_chat_messages_role"),
    )

    op.create_table(
        "agent_proposals",
        sa.Column("proposal_id", sa.Text(), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("courses.id", ondelete="SET NULL"), nullable=True),
        sa.Column("action_type", sa.Text(), nullable=False),
        sa.Column("payload_json", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("status", sa.Text(), nullable=False, server_default="PENDING"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('PENDING','CONFIRMED','REJECTED')", name="ck_agent_proposals_status"),
    )

    op.create_table(
        "token_usage_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("module", sa.Text(), nullable=False),
        sa.Column("model_id", sa.Text(), nullable=False),
        sa.Column("input_tokens", sa.Integer(), nullable=False, default=0),
        sa.Column("output_tokens", sa.Integer(), nullable=False, default=0),
        sa.Column("thoughts_tokens", sa.Integer(), nullable=False, default=0),
        sa.Column("cached_tokens", sa.Integer(), nullable=False, default=0),
        sa.Column("estimated_usd", sa.Numeric(10, 6), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("module IN ('m0','m1','m2')", name="ck_token_usage_module"),
    )


def downgrade() -> None:
    tables = [
        "token_usage_logs",
        "agent_proposals",
        "chat_messages",
        "chat_sessions",
        "user_daily_activity",
        "study_schedules",
        "mock_exams",
        "flashcards",
        "concept_lessons",
        "user_concept_mastery",
        "exam_dna_reports",
        "concept_edges",
        "concept_nodes",
        "document_chunks",
        "documents",
        "calendar_events",
        "courses",
        "user_profiles",
        "users",
    ]
    for table in tables:
        op.drop_table(table)
