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
  learningStyle: LearningStyleSchema,
  targetGpa: z.number().min(0).max(4),
  semanticContext: z.object({
    preferredLanguage: z.string(),
    knownStrengths: z.array(z.string()),
    recurringWeaknesses: z.array(z.string()),
    studyNotes: z.string(),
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

// --- M1: Knowledge, Documents, Hybrid Search RRF, Graph & Exam DNA ---

export const DocTypeSchema = z.enum(["slides", "curr", "exam"]);
export type DocType = z.infer<typeof DocTypeSchema>;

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

export const MockExamSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  title: z.string(),
  focusMode: z.enum(["exam_dna", "weak_nodes", "full"]),
  durationMinutes: z.number().int(),
  questions: z.array(MockQuestionSchema),
  status: z.enum(["READY", "SUBMITTED"]),
  score: z.number().nullable(),
  createdAt: z.string(),
});
export type MockExam = z.infer<typeof MockExamSchema>;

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
