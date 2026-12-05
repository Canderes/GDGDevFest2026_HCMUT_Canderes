"""M2 Learning wire schemas (camelCase) + Gemini structured-output schemas.

Wire shapes mirror `frontend/src/contracts/api.ts` (branch feat/m3-contract-v2-sync):
`MockQuestionSchema`, `MockExamSchema`, `GenerateMockExamRequestSchema`, `SubmitMockExamResponseSchema`.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from core.schemas import CamelModel

ExamPeriod = Literal["midterm", "final"]
ExamDifficulty = Literal["basic", "sample_match", "hard", "weak_focus"]
BloomLevel = Literal["Remember", "Understand", "Apply"]
FocusMode = Literal["exam_dna", "weak_nodes", "full"]

MAX_QUESTIONS_PER_EXAM = 50
MAX_QUESTIONS_PER_AI_CALL = 15  # ISS-002: batch <= 15 questions per call to avoid truncated JSON


# ---------- REST wire schemas ----------


class GenerateMockExamRequest(CamelModel):
    period: ExamPeriod = "midterm"
    difficulty: ExamDifficulty = "sample_match"
    question_count: int = Field(default=10, ge=1, le=MAX_QUESTIONS_PER_EXAM)
    follow_sample_exam: bool = True


class MockQuestionOut(CamelModel):
    id: str
    concept_node_id: str
    concept_label: str
    difficulty: BloomLevel
    question: str
    options: list[str]
    correct_index: int
    explanation: str
    citation: str


class MockExamOut(CamelModel):
    id: str
    course_id: str
    title: str
    focus_mode: FocusMode
    period: ExamPeriod
    difficulty: ExamDifficulty
    question_count: int
    based_on_sample: bool
    sample_source: str | None
    duration_minutes: int
    questions: list[MockQuestionOut]
    flagged_ids: list[str]
    status: Literal["READY", "SUBMITTED"]
    score: float | None
    created_at: datetime


class SubmitMockExamRequest(CamelModel):
    # questionId -> chosen option index (unanswered questions are simply absent)
    answers: dict[str, int] = Field(default_factory=dict)
    flagged_ids: list[str] = Field(default_factory=list)
    # Contract v2.1 optional reflection fields (journal is still written automatically without them)
    reflection_note: str | None = Field(default=None, max_length=1000)
    confidence_level: int | None = Field(default=None, ge=1, le=5)
    mistake_tags: list[str] = Field(default_factory=list, max_length=10)


class MasteryUpdateOut(CamelModel):
    concept_node_id: str
    previous_mastery: float
    mastery_score: float
    heatmap_color: Literal["red", "yellow", "green"]
    attempts_count: int


class SubmitMockExamResponse(CamelModel):
    exam_id: str
    score: float  # percent 0..100 (same scale as frontend mock-service)
    correct_count: int
    total_count: int
    already_submitted: bool = False
    mastery_updates: list[MasteryUpdateOut] = Field(default_factory=list)
    # Contract v2.1 Auto Exam Journal: score change vs the previous submitted exam of this course (0..10 scale)
    score_delta: float | None = None
    journal_entry_id: str | None = None
    weak_topics: list[str] = Field(default_factory=list)


# ---------- Gemini structured output (plain BaseModel: simple types only for response_schema) ----------


class LLMQuestion(BaseModel):
    concept_key: str
    bloom_level: str
    question: str
    options: list[str]
    correct_index: int
    explanation: str
    source_index: int


class LLMQuestionBatch(BaseModel):
    questions: list[LLMQuestion]
