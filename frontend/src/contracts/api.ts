import { z } from "zod";

/**
 * Shared REST API Contracts — Mapped 1:1 with specs/00-shared-contracts.md
 * Owner: M3 consumes strictly this contract; M0 owns contract updates.
 */

// --- M0: Core, Health, Profile, Courses ---

export const HealthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  pgvector: z.boolean(),
  mockAi: z.boolean(),
  budgetUsedUsd: z.number(),
  budgetCapUsd: z.number(),
  budgetTier: z.enum(["NORMAL", "DEGRADED_LITE", "HARD_LOCK"]),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const LearningStyleSchema = z.enum([
  "visual_examples",
  "formal_theory",
  "practice_first",
]);
export type LearningStyle = z.infer<typeof LearningStyleSchema>;

export const UserProfileSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  email: z.string(),
  major: z.string(),
  academicYear: z.number().int().min(1).max(6),
  learningStyle: LearningStyleSchema.nullable().optional(),
  targetGpa: z.number().min(0).max(4),
  onboardingCompleted: z.boolean().optional(),
  backgroundSummary: z.string().optional(),
  googleCalendarConnected: z.boolean().optional(),
  semanticContext: z.object({
    preferredLanguage: z.string().optional(),
    knownStrengths: z.array(z.string()).optional(),
    recurringWeaknesses: z.array(z.string()).optional(),
    studyNotes: z.string().optional(),
  }),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const CourseSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  examDate: z.string().nullable(),
  semester: z.string(),
});
export type Course = z.infer<typeof CourseSchema>;

export const ApiErrorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "BUDGET_EXCEEDED",
  "NOT_FOUND",
  "UPSTREAM_AI_ERROR",
  "STORAGE_ERROR",
  "UNAUTHORIZED",
  "RATE_LIMITED",
  "SERVICE_UNAVAILABLE",
  "NETWORK_ERROR",
  "UNKNOWN_ERROR",
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export const ApiErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.unknown()).optional(),
  }),
});
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export const AuthLoginResponseSchema = z.object({
  accessToken: z.string(),
  tokenType: z.string().default("bearer"),
  onboardingCompleted: z.boolean().optional(),
  user: z.object({
    id: z.string(),
    email: z.string(),
    displayName: z.string(),
  }),
});
export type AuthLoginResponse = z.infer<typeof AuthLoginResponseSchema>;

export const CalendarEventTypeSchema = z.enum(["exam", "deadline", "lab", "study", "personal"]);
export type CalendarEventType = z.infer<typeof CalendarEventTypeSchema>;

export const CalendarEventSchema = z.object({
  id: z.string(),
  courseId: z.string().nullable().optional(),
  courseCode: z.string().optional(),
  eventDate: z.string(),
  eventTime: z.string(),
  endTime: z.string().nullable().optional(),
  title: z.string(),
  description: z.string().optional(),
  eventType: CalendarEventTypeSchema,
  source: z.enum(["local", "google_calendar"]).optional(),
  externalEventId: z.string().nullable().optional(),
  syncStatus: z.enum(["local_only", "synced", "pending_sync", "sync_error"]).optional(),
  lastSyncedAt: z.string().nullable().optional(),
});
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;

export const GoogleCalendarSyncResponseSchema = z.object({
  mode: z.enum(["standalone_local", "synced"]),
  connected: z.boolean(),
  pushedCount: z.number().int(),
  pulledCount: z.number().int(),
  pendingLocalCount: z.number().int(),
  message: z.string(),
});
export type GoogleCalendarSyncResponse = z.infer<typeof GoogleCalendarSyncResponseSchema>;

export const JournalEntryTypeSchema = z.enum([
  "exam_reflection",
  "study_reflection",
  "onboarding_baseline",
  "milestone",
]);
export type JournalEntryType = z.infer<typeof JournalEntryTypeSchema>;

export const JournalEntrySchema = z.object({
  id: z.string(),
  courseId: z.string().nullable().optional(),
  mockExamId: z.string().nullable().optional(),
  entryType: JournalEntryTypeSchema,
  title: z.string(),
  contentMd: z.string(),
  scoreSnapshot: z.number().nullable().optional(),
  confidenceLevel: z.number().int().min(1).max(5).nullable().optional(),
  mistakeTags: z.array(z.string()).default([]),
  aiInsight: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});
export type JournalEntry = z.infer<typeof JournalEntrySchema>;

export const ExamProgressSummarySchema = z.object({
  courseId: z.string().nullable().optional(),
  totalAttempts: z.number().int(),
  latestScore: z.number().nullable(),
  previousScore: z.number().nullable(),
  scoreDelta: z.number().nullable(),
  averageConfidence: z.number().nullable(),
  timeline: z.array(
    z.object({
      journalId: z.string(),
      courseId: z.string().nullable().optional(),
      mockExamId: z.string().nullable().optional(),
      title: z.string(),
      scoreSnapshot: z.number().nullable().optional(),
      confidenceLevel: z.number().int().nullable().optional(),
      recordedAt: z.string(),
    })
  ),
});
export type ExamProgressSummary = z.infer<typeof ExamProgressSummarySchema>;

// --- M1: Knowledge, Documents, Hybrid Search RRF, Graph & Exam DNA ---

export const DocTypeSchema = z.enum(["slides", "curr", "exam"]);
export type DocType = z.infer<typeof DocTypeSchema>;

export const UploadDocTypeSchema = z.enum(["auto", "slides", "curr", "exam"]);
export type UploadDocType = z.infer<typeof UploadDocTypeSchema>;

export const DocStatusSchema = z.enum([
  "UPLOADED",
  "PARSING_PAGES",
  "EMBEDDING_CHUNKS",
  "EXTRACTING_GRAPH",
  "READY",
  "FAILED",
]);
export type DocStatus = z.infer<typeof DocStatusSchema>;

export const DocumentItemSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  docType: DocTypeSchema,
  detectedDocType: DocTypeSchema.optional(),
  filename: z.string(),
  sha256Hash: z.string(),
  pageCount: z.number().int(),
  status: DocStatusSchema,
  failedStep: z.string().nullable(),
  errorMessage: z.string().nullable(),
  deduplicated: z.boolean().optional(),
  createdAt: z.string(),
});
export type DocumentItem = z.infer<typeof DocumentItemSchema>;

export const BatchRejectedItemSchema = z.object({
  index: z.number().int().optional(),
  filename: z.string(),
  code: z.string().optional(),
  reason: z.string(),
});
export type BatchRejectedItem = z.infer<typeof BatchRejectedItemSchema>;

export const BatchUploadResultSchema = z.object({
  items: z.array(DocumentItemSchema),
  rejected: z.array(BatchRejectedItemSchema).default([]),
});
export type BatchUploadResult = z.infer<typeof BatchUploadResultSchema>;

export const SearchChunkSchema = z.object({
  id: z.string(),
  sourceFile: z.string(),
  pageNumber: z.number().int(),
  sectionTitle: z.string(),
  snippet: z.string(),
  rrfScore: z.number(),
  matchSource: z.enum(["hybrid", "vector", "fts"]),
});
export type SearchChunk = z.infer<typeof SearchChunkSchema>;

export const HeatmapColorSchema = z.enum(["red", "yellow", "green"]);
export type HeatmapColor = z.infer<typeof HeatmapColorSchema>;

export const ConceptNodeSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  conceptKey: z.string(),
  label: z.string(),
  summary: z.string(),
  chapter: z.string(),
  examWeight: z.number().min(0).max(1),
  isExamHotspot: z.boolean(),
  masteryScore: z.number().min(0).max(1),
  heatmapColor: HeatmapColorSchema,
  attemptsCount: z.number().int(),
  sourceCitations: z.array(
    z.object({
      file: z.string(),
      pages: z.array(z.number().int()),
    })
  ),
  position: z.object({ x: z.number(), y: z.number() }),
});
export type ConceptNode = z.infer<typeof ConceptNodeSchema>;

export const ConceptEdgeSchema = z.object({
  id: z.string(),
  sourceNodeId: z.string(),
  targetNodeId: z.string(),
  edgeType: z.enum(["PREREQUISITE", "PART_OF", "RELATED"]),
  weight: z.number(),
});
export type ConceptEdge = z.infer<typeof ConceptEdgeSchema>;

export const CourseGraphSchema = z.object({
  courseId: z.string(),
  nodes: z.array(ConceptNodeSchema),
  edges: z.array(ConceptEdgeSchema),
});
export type CourseGraph = z.infer<typeof CourseGraphSchema>;

export const ExamDnaReportSchema = z.object({
  courseId: z.string(),
  analyzedExamsCount: z.number().int(),
  updatedAt: z.string(),
  chapterWeights: z.array(
    z.object({
      chapter: z.string(),
      weightPercent: z.number(),
      questionTypes: z.array(z.string()),
      topConceptKeys: z.array(z.string()),
    })
  ),
  bloomDistribution: z.object({
    remember: z.number(),
    understand: z.number(),
    apply: z.number(),
    analyze: z.number(),
  }),
  strategicAdvice: z.string(),
});
export type ExamDnaReport = z.infer<typeof ExamDnaReportSchema>;

// --- M2: Socratic Snap, FSRS-6 Flashcards, Mock Exams, Calendar & Proposals ---

export const SocraticSnapResultSchema = z.object({
  id: z.string(),
  recognizedSteps: z.array(z.string()),
  verificationPassed: z.boolean(),
  pythonCheckSummary: z.string(),
  firstErrorStepIndex: z.number().int().nullable(),
  errorCategory: z.string(),
  hintLevel1Socratic: z.string(),
  hintLevel2Detailed: z.string(),
  fullSolutionHidden: z.string(),
  relatedConceptKeys: z.array(z.string()),
  masteryDelta: z.number(),
});
export type SocraticSnapResult = z.infer<typeof SocraticSnapResultSchema>;

export const FsrsStateSchema = z.object({
  stability: z.number(),
  difficulty: z.number(),
  retrievability: z.number(),
  reps: z.number().int(),
  lapses: z.number().int(),
  state: z.enum(["NEW", "LEARNING", "REVIEW", "RELEARNING"]),
});
export type FsrsState = z.infer<typeof FsrsStateSchema>;

export const FlashcardSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  conceptNodeId: z.string().nullable(),
  conceptLabel: z.string(),
  front: z.string(),
  back: z.string(),
  citation: z.string().nullable(),
  fsrsState: FsrsStateSchema,
  dueAt: z.string(),
});
export type Flashcard = z.infer<typeof FlashcardSchema>;

export const MockQuestionSchema = z.object({
  id: z.string(),
  conceptNodeId: z.string(),
  conceptLabel: z.string(),
  difficulty: z.enum(["Remember", "Understand", "Apply"]),
  question: z.string(),
  options: z.array(z.string()),
  correctIndex: z.number().int(),
  explanation: z.string(),
  citation: z.string(),
});
export type MockQuestion = z.infer<typeof MockQuestionSchema>;

export const ExamPeriodSchema = z.enum(["midterm", "final"]);
export type ExamPeriod = z.infer<typeof ExamPeriodSchema>;

export const ExamDifficultySchema = z.enum(["basic", "sample_match", "hard", "weak_focus"]);
export type ExamDifficulty = z.infer<typeof ExamDifficultySchema>;

export const MockExamSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  title: z.string(),
  focusMode: z.enum(["exam_dna", "weak_nodes", "full"]).optional(),
  period: ExamPeriodSchema.optional(),
  difficulty: ExamDifficultySchema.optional(),
  questionCount: z.number().int().optional(),
  basedOnSample: z.boolean().optional(),
  sampleSource: z.string().nullable().optional(),
  durationMinutes: z.number().int(),
  questions: z.array(MockQuestionSchema),
  flaggedIds: z.array(z.string()).optional(),
  status: z.enum(["READY", "SUBMITTED"]),
  score: z.number().nullable(),
  createdAt: z.string(),
});
export type MockExam = z.infer<typeof MockExamSchema>;

export const GenerateMockExamRequestSchema = z.object({
  period: ExamPeriodSchema,
  difficulty: ExamDifficultySchema,
  questionCount: z.number().int().min(1).max(50),
  followSampleExam: z.boolean(),
});
export type GenerateMockExamRequest = z.infer<typeof GenerateMockExamRequestSchema>;

export const SubmitMockExamResponseSchema = z.object({
  examId: z.string(),
  score: z.number(),
  correctCount: z.number().int(),
  totalCount: z.number().int(),
});
export type SubmitMockExamResponse = z.infer<typeof SubmitMockExamResponseSchema>;

export const ChatChannelSchema = z.enum(["agent_orb", "qna", "lesson"]);
export type ChatChannel = z.infer<typeof ChatChannelSchema>;

export const LessonQuizSubmitResponseSchema = z.object({
  lessonId: z.string(),
  score: z.number(),
  correctCount: z.number().int(),
  totalCount: z.number().int(),
});
export type LessonQuizSubmitResponse = z.infer<typeof LessonQuizSubmitResponseSchema>;

export const GamificationBadgeSchema = z.object({
  id: z.string(),
  title: z.string(),
  subtitle: z.string(),
  requirementDays: z.number().int(),
  icon: z.enum(["flame", "zap", "award", "crown", "shield"]),
  unlocked: z.boolean(),
});
export type GamificationBadge = z.infer<typeof GamificationBadgeSchema>;

export const GamificationSummarySchema = z.object({
  streakDays: z.number().int(),
  dailyFocusMinutes: z.number().int(),
  dailyRecallCompleted: z.number().int(),
  dailyRecallGoal: z.number().int(),
  badges: z.array(GamificationBadgeSchema),
});
export type GamificationSummary = z.infer<typeof GamificationSummarySchema>;

export const ScheduleItemSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  conceptNodeIds: z.array(z.string()),
  conceptLabels: z.array(z.string()),
  title: z.string(),
  scheduledDate: z.string(),
  durationMinutes: z.number().int(),
  priorityScore: z.number(),
  priorityBreakdown: z.object({
    examWeight: z.number(),
    masteryGap: z.number(),
    urgency: z.number(),
  }),
  status: z.enum(["PLANNED", "IN_PROGRESS", "DONE", "SKIPPED"]),
  proposalId: z.string().nullable(),
});
export type ScheduleItem = z.infer<typeof ScheduleItemSchema>;

export function computeHeatmapColor(mastery: number): HeatmapColor {
  if (mastery < 0.5) return "red";
  if (mastery < 0.8) return "yellow";
  return "green";
}
