import {
  ApiErrorCode,
  ApiErrorEnvelopeSchema,
  AuthLoginResponse,
  BatchUploadResult,
  CalendarEvent,
  CalendarEventType,
  ChatChannel,
  Course,
  CourseGraph,
  DocumentItem,
  ExamDnaReport,
  ExamPeriod,
  ExamProgressSummary,
  Flashcard,
  GamificationSummary,
  GenerateMockExamRequest,
  GoogleCalendarSyncResponse,
  HealthResponse,
  JournalEntry,
  JournalEntryType,
  LessonQuizSubmitResponse,
  MockExam,
  ScheduleItem,
  SearchChunk,
  SocraticSnapResult,
  SubmitMockExamResponse,
  UploadDocType,
  UserProfile,
} from "@/contracts/api";
import { AgentStreamEvent, parseAgentStreamEvent } from "@/contracts/sse";
import type { LessonConceptUnit } from "@/services/workspace-lessons";
import { mockStudyService } from "./mock-service";

export const MAX_BATCH_UPLOAD_FILES = 10;
export const MAX_UPLOAD_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per ISS-002

export type UploadFileInput = File | { name: string; size: number; blob?: Blob };

export interface StreamAgentChatOptions {
  channel?: ChatChannel;
  sessionId?: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | string;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    options: { status: number; code: ApiErrorCode | string; details?: Record<string, unknown> }
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
  }
}

export function formatApiErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.code === "BUDGET_EXCEEDED") {
      return "Hệ thống AI đang ở chế độ tiết kiệm ngân sách. Bạn vẫn có thể xem bài học, đồ thị và ôn Flashcard bình thường.";
    }
    if (err.status === 429 || err.code === "RATE_LIMITED") {
      return "Bạn đang gửi yêu cầu hơi nhanh. Vui lòng đợi vài giây rồi thử lại nhé.";
    }
    if (err.code === "STORAGE_ERROR") {
      return "Hệ thống lưu trữ tài liệu tạm thời gặp sự cố. Vui lòng thử tải lại sau ít phút.";
    }
    if (err.status === 503 || err.code === "SERVICE_UNAVAILABLE" || err.code === "UPSTREAM_AI_ERROR") {
      return "Dịch vụ AI tạm thời quá tải. Vui lòng thử lại sau giây lát.";
    }
    if (err.status === 401 || err.code === "UNAUTHORIZED") {
      return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
    }
    if (err.code === "NETWORK_ERROR") {
      return "Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng hoặc trạng thái Backend.";
    }
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Đã xảy ra lỗi ngoài ý muốn. Vui lòng thử lại.";
}

const TOKEN_STORAGE_KEY = "canderes_access_token";
let inMemoryAccessToken: string | null = null;

export function getAuthToken(): string | null {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  if (typeof window !== "undefined") {
    try {
      return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }
  return null;
}

export function setAuthToken(token: string | null): void {
  inMemoryAccessToken = token;
  if (typeof window !== "undefined") {
    try {
      if (token) window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      else window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
}

/**
 * Clean Backend Abstraction Layer (M3 <-> M0/M1/M2) matching specs/00-shared-contracts.md (v2).
 * Flip NEXT_PUBLIC_USE_MOCK=false to connect live to FastAPI http://localhost:8000
 * without changing a single UI component!
 */
export interface StudyApiClient {
  // M0: Auth, Register/Onboarding, Core, Profile, Courses, Calendar Events & Journals
  register(payload: {
    email: string;
    password: string;
    displayName: string;
    major?: string;
    academicYear?: number;
    targetGpa?: number;
    backgroundSummary?: string;
    initialJournalNote?: string;
  }): Promise<AuthLoginResponse>;
  login(email: string, password?: string): Promise<AuthLoginResponse>;
  getHealth(): Promise<HealthResponse>;
  getProfile(): Promise<UserProfile>;
  updateProfile(profile: UserProfile): Promise<UserProfile>;
  completeOnboarding(payload: {
    major: string;
    academicYear: number;
    targetGpa: number;
    backgroundSummary: string;
    initialJournalNote?: string;
  }): Promise<UserProfile>;
  getCourses(): Promise<Course[]>;
  createCourse(payload: { code: string; title: string; semester?: string; examDate?: string | null }): Promise<Course>;
  getCalendarEvents(): Promise<CalendarEvent[]>;
  createCalendarEvent(payload: {
    courseId?: string | null;
    eventDate: string;
    eventTime: string;
    endTime?: string | null;
    title: string;
    description?: string;
    eventType: CalendarEventType;
  }): Promise<CalendarEvent>;
  updateCalendarEvent(
    eventId: string,
    payload: Partial<{
      courseId: string | null;
      eventDate: string;
      eventTime: string;
      endTime: string | null;
      title: string;
      description: string;
      eventType: CalendarEventType;
    }>
  ): Promise<CalendarEvent>;
  deleteCalendarEvent(eventId: string): Promise<void>;
  syncGoogleCalendar(payload?: { accessToken?: string; calendarId?: string }): Promise<GoogleCalendarSyncResponse>;
  getJournals(filters?: { courseId?: string; entryType?: JournalEntryType; mockExamId?: string }): Promise<JournalEntry[]>;
  createJournal(payload: {
    courseId?: string | null;
    mockExamId?: string | null;
    entryType: JournalEntryType;
    title: string;
    contentMd: string;
    scoreSnapshot?: number | null;
    confidenceLevel?: number | null;
    mistakeTags?: string[];
  }): Promise<JournalEntry>;
  deleteJournal(journalId: string): Promise<void>;
  getExamProgress(courseId?: string): Promise<ExamProgressSummary>;

  // M1: Knowledge, Folder Upload Auto-Classify, Hybrid RAG, Graph & Exam DNA
  getDocuments(courseId: string): Promise<DocumentItem[]>;
  uploadDocument(
    courseId: string,
    file: UploadFileInput,
    docType: UploadDocType,
    onProgress?: (doc: DocumentItem) => void
  ): Promise<DocumentItem>;
  uploadDocumentBatch(
    courseId: string,
    files: UploadFileInput[],
    docType?: UploadDocType
  ): Promise<BatchUploadResult>;
  retryDocument(courseId: string, docId: string): Promise<DocumentItem>;
  hybridSearch(courseId: string, query: string, topK?: number): Promise<SearchChunk[]>;
  getCourseGraph(courseId: string): Promise<CourseGraph>;
  getExamDna(courseId: string): Promise<ExamDnaReport>;

  // M2: Lessons, Mock Exam Studio, Agent SSE, HITL Proposals, Socratic Snap, FSRS-6, Gamification, Calendar & Mermaid Repair
  getScheduleLessons(scheduleId: string, courseId?: string): Promise<LessonConceptUnit[]>;
  submitLessonQuiz(lessonId: string, answers: Record<string, number>): Promise<LessonQuizSubmitResponse>;
  getMockExams(courseId: string, period?: ExamPeriod): Promise<MockExam[]>;
  generateMockExam(courseId: string, payload: GenerateMockExamRequest): Promise<MockExam>;
  submitMockExam(
    examId: string,
    payload: { answers: Record<string, number>; flaggedIds?: string[] }
  ): Promise<SubmitMockExamResponse>;
  getMockExam(courseId: string): Promise<MockExam>;
  streamAgentChat(
    courseId: string,
    message: string,
    activeNodeIds: string[],
    onEvent: (event: AgentStreamEvent) => void,
    options?: StreamAgentChatOptions
  ): Promise<void>;
  confirmProposal(proposalId: string): Promise<{ ok: boolean; alreadyCommitted?: boolean }>;
  rejectProposal(proposalId: string): Promise<{ ok: boolean }>;
  runSocraticSnap(
    courseId: string,
    payload: {
      problemStatement: string;
      codeText?: string;
      imageFile?: File | Blob;
      imagePreviewName?: string;
      conceptNodeId?: string;
    }
  ): Promise<SocraticSnapResult>;
  getFlashcards(courseId?: string): Promise<Flashcard[]>;
  generateFlashcards(courseId: string, payload?: { conceptNodeId?: string; count?: number }): Promise<Flashcard[]>;
  reviewFlashcard(
    cardId: string,
    rating: 1 | 2 | 3 | 4
  ): Promise<{ nextIntervalDays: number; stability: number; difficulty: number }>;
  getGamificationSummary(): Promise<GamificationSummary>;
  logFocusMinutes(minutes: number): Promise<{ focusMinutes: number; streakDays?: number }>;
  getSchedules(courseId?: string): Promise<ScheduleItem[]>;
  autoPlanSchedule(courseId: string): Promise<ScheduleItem[]>;
  updateScheduleStatus(scheduleId: string, status: ScheduleItem["status"]): Promise<ScheduleItem>;
  repairMermaid(brokenCode: string, parserError: string): Promise<{ repairedCode: string }>;
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const USE_MOCK = (process.env.NEXT_PUBLIC_USE_MOCK ?? "true") !== "false";

function mapStatusToDefaultCode(status: number): ApiErrorCode {
  if (status === 401) return "UNAUTHORIZED";
  if (status === 404) return "NOT_FOUND";
  if (status === 422 || status === 400) return "VALIDATION_ERROR";
  if (status === 429) return "RATE_LIMITED";
  if (status === 503) return "SERVICE_UNAVAILABLE";
  return "UNKNOWN_ERROR";
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  let rawText = "";
  try {
    rawText = await res.text();
    const json = JSON.parse(rawText);
    const envelope = ApiErrorEnvelopeSchema.safeParse(json);
    if (envelope.success) {
      return new ApiClientError(envelope.data.error.message, {
        status: res.status,
        code: envelope.data.error.code,
        details: envelope.data.error.details,
      });
    }
    if (typeof json?.detail === "string") {
      return new ApiClientError(json.detail, {
        status: res.status,
        code: mapStatusToDefaultCode(res.status),
      });
    }
  } catch {
    // Non-JSON error body
  }

  return new ApiClientError(rawText || `HTTP ${res.status}`, {
    status: res.status,
    code: mapStatusToDefaultCode(res.status),
  });
}

function appendFileToFormData(form: FormData, fieldName: string, input: UploadFileInput): void {
  if (typeof File !== "undefined" && input instanceof File) {
    form.append(fieldName, input, input.name);
    return;
  }
  const blob =
    "blob" in input && input.blob
      ? input.blob
      : new Blob([""], { type: "application/octet-stream" });
  form.append(fieldName, blob, input.name);
}

/**
 * Factory for HTTP Client pointing directly to FastAPI Backend (M0/M1/M2)
 * per specs/00-shared-contracts.md (v2 — camelCase wire format).
 */
export function createHttpStudyService(
  baseUrl: string = API_BASE,
  fetchImpl: typeof fetch = fetch
): StudyApiClient {
  const buildHeaders = (extra?: Record<string, string>): Record<string, string> => {
    const headers: Record<string, string> = { ...(extra ?? {}) };
    const token = getAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  };

  const requestJson = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
    const baseHeaders = isFormData ? buildHeaders() : buildHeaders({ "Content-Type": "application/json" });
    const mergedHeaders = { ...baseHeaders, ...(init?.headers as Record<string, string> | undefined) };

    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        ...init,
        headers: mergedHeaders,
      });
    } catch (err) {
      throw new ApiClientError(
        err instanceof Error ? err.message : "Network request failed",
        { status: 0, code: "NETWORK_ERROR" }
      );
    }

    if (!res.ok) {
      throw await parseErrorResponse(res);
    }

    if (res.status === 204) {
      return undefined as T;
    }

    return (await res.json()) as T;
  };

  return {
    async register(payload) {
      const data = await requestJson<AuthLoginResponse>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (data.accessToken) {
        setAuthToken(data.accessToken);
      }
      return data;
    },

    async login(email, password) {
      const data = await requestJson<AuthLoginResponse>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify(password ? { email, password } : { email }),
      });
      if (data.accessToken) {
        setAuthToken(data.accessToken);
      }
      return data;
    },

    async getHealth() {
      return requestJson<HealthResponse>("/api/v1/health");
    },

    async getProfile() {
      return requestJson<UserProfile>("/api/v1/profile");
    },

    async updateProfile(profile) {
      return requestJson<UserProfile>("/api/v1/profile", {
        method: "PUT",
        body: JSON.stringify(profile),
      });
    },

    async completeOnboarding(payload) {
      return requestJson<UserProfile>("/api/v1/profile/onboarding", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    async getCourses() {
      return requestJson<Course[]>("/api/v1/courses");
    },

    async createCourse(payload) {
      return requestJson<Course>("/api/v1/courses", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    async getCalendarEvents() {
      return requestJson<CalendarEvent[]>("/api/v1/calendar/events");
    },

    async createCalendarEvent(payload) {
      return requestJson<CalendarEvent>("/api/v1/calendar/events", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    async updateCalendarEvent(eventId, payload) {
      return requestJson<CalendarEvent>(`/api/v1/calendar/events/${encodeURIComponent(eventId)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    async deleteCalendarEvent(eventId) {
      await requestJson<void>(`/api/v1/calendar/events/${encodeURIComponent(eventId)}`, {
        method: "DELETE",
      });
    },

    async syncGoogleCalendar(payload) {
      return requestJson<GoogleCalendarSyncResponse>("/api/v1/calendar/google/sync", {
        method: "POST",
        body: JSON.stringify(payload ?? {}),
      });
    },

    async getJournals(filters) {
      const params = new URLSearchParams();
      if (filters?.courseId) params.set("courseId", filters.courseId);
      if (filters?.entryType) params.set("entryType", filters.entryType);
      if (filters?.mockExamId) params.set("mockExamId", filters.mockExamId);
      const qs = params.toString() ? `?${params.toString()}` : "";
      return requestJson<JournalEntry[]>(`/api/v1/journals${qs}`);
    },

    async createJournal(payload) {
      return requestJson<JournalEntry>("/api/v1/journals", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    async deleteJournal(journalId) {
      await requestJson<void>(`/api/v1/journals/${encodeURIComponent(journalId)}`, {
        method: "DELETE",
      });
    },

    async getExamProgress(courseId) {
      const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : "";
      return requestJson<ExamProgressSummary>(`/api/v1/journals/exam-progress${qs}`);
    },

    async getDocuments(courseId) {
      return requestJson<DocumentItem[]>(`/api/v1/courses/${encodeURIComponent(courseId)}/documents`);
    },

    async uploadDocument(courseId, file, docType) {
      if (file.size > MAX_UPLOAD_FILE_BYTES) {
        throw new ApiClientError(`Tệp "${file.name}" vượt quá giới hạn 15MB/tệp.`, {
          status: 400,
          code: "VALIDATION_ERROR",
        });
      }
      const form = new FormData();
      form.append("doc_type", docType);
      appendFileToFormData(form, "file", file);
      return requestJson<DocumentItem>(`/api/v1/courses/${encodeURIComponent(courseId)}/documents`, {
        method: "POST",
        body: form,
      });
    },

    async uploadDocumentBatch(courseId, files, docType = "auto") {
      if (files.length === 0) {
        throw new ApiClientError("Vui lòng chọn ít nhất 1 tệp để tải lên.", {
          status: 400,
          code: "VALIDATION_ERROR",
        });
      }
      if (files.length > MAX_BATCH_UPLOAD_FILES) {
        throw new ApiClientError(
          `Mỗi đợt chỉ hỗ trợ tối đa ${MAX_BATCH_UPLOAD_FILES} tệp để bảo vệ ngân sách xử lý.`,
          { status: 400, code: "VALIDATION_ERROR" }
        );
      }

      // Contract v2.1 (PR #2 & PR #3): Filter oversized files individually, keep original-index map,
      // and remap server multipart indices back to original selection indices for BOTH 202 and 422/429/503!
      const validFiles: UploadFileInput[] = [];
      const validOriginalIndices: number[] = [];
      const clientRejected: BatchUploadResult["rejected"] = [];
      files.forEach((f, originalIndex) => {
        if (f.size > MAX_UPLOAD_FILE_BYTES) {
          clientRejected.push({
            index: originalIndex,
            filename: f.name,
            code: "FILE_TOO_LARGE",
            reason: "Vượt giới hạn 15MB/tệp",
          });
        } else {
          validFiles.push(f);
          validOriginalIndices.push(originalIndex);
        }
      });

      if (validFiles.length === 0) {
        return { items: [], rejected: clientRejected };
      }

      const remapServerRejected = (
        serverRejected: BatchUploadResult["rejected"] | undefined
      ): BatchUploadResult["rejected"] => {
        return (serverRejected ?? []).map((item) => {
          const mappedIndex =
            typeof item.index === "number" && item.index >= 0 && item.index < validOriginalIndices.length
              ? validOriginalIndices[item.index]
              : item.index;
          return { ...item, index: mappedIndex };
        });
      };

      const mergeAndSortRejected = (
        serverRejected: BatchUploadResult["rejected"] | undefined
      ): BatchUploadResult["rejected"] => {
        return [...clientRejected, ...remapServerRejected(serverRejected)].sort(
          (a, b) => (a.index ?? Number.MAX_SAFE_INTEGER) - (b.index ?? Number.MAX_SAFE_INTEGER)
        );
      };

      const form = new FormData();
      form.append("doc_type", docType);
      for (const file of validFiles) {
        appendFileToFormData(form, "files", file);
      }

      try {
        const serverResult = await requestJson<BatchUploadResult>(
          `/api/v1/courses/${encodeURIComponent(courseId)}/documents/batch`,
          {
            method: "POST",
            body: form,
          }
        );

        return {
          items: serverResult.items,
          rejected: mergeAndSortRejected(serverResult.rejected),
        };
      } catch (err) {
        if (err instanceof ApiClientError && err.details && Array.isArray(err.details.rejected)) {
          const merged = mergeAndSortRejected(err.details.rejected as BatchUploadResult["rejected"]);
          throw new ApiClientError(err.message, {
            status: err.status,
            code: err.code,
            details: { ...err.details, rejected: merged },
          });
        }
        throw err;
      }
    },

    async retryDocument(courseId, docId) {
      return requestJson<DocumentItem>(
        `/api/v1/courses/${encodeURIComponent(courseId)}/documents/${encodeURIComponent(docId)}/retry`,
        { method: "POST" }
      );
    },

    async hybridSearch(courseId, query, topK = 6) {
      return requestJson<SearchChunk[]>(`/api/v1/courses/${encodeURIComponent(courseId)}/search`, {
        method: "POST",
        body: JSON.stringify({ query, topK }),
      });
    },

    async getCourseGraph(courseId) {
      return requestJson<CourseGraph>(`/api/v1/courses/${encodeURIComponent(courseId)}/graph`);
    },

    async getExamDna(courseId) {
      return requestJson<ExamDnaReport>(`/api/v1/courses/${encodeURIComponent(courseId)}/exam-dna`);
    },

    async getScheduleLessons(scheduleId) {
      return requestJson<LessonConceptUnit[]>(
        `/api/v1/schedules/${encodeURIComponent(scheduleId)}/lessons`,
        { method: "POST" }
      );
    },

    async submitLessonQuiz(lessonId, answers) {
      return requestJson<LessonQuizSubmitResponse>(
        `/api/v1/lessons/${encodeURIComponent(lessonId)}/quiz/submit`,
        {
          method: "POST",
          body: JSON.stringify({ answers }),
        }
      );
    },

    async getMockExams(courseId, period) {
      const qs = period ? `?period=${encodeURIComponent(period)}` : "";
      return requestJson<MockExam[]>(
        `/api/v1/courses/${encodeURIComponent(courseId)}/mock-exams${qs}`
      );
    },

    async generateMockExam(courseId, payload) {
      return requestJson<MockExam>(
        `/api/v1/courses/${encodeURIComponent(courseId)}/mock-exams/generate`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    async submitMockExam(examId, payload) {
      return requestJson<SubmitMockExamResponse>(
        `/api/v1/mock-exams/${encodeURIComponent(examId)}/submit`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    async getMockExam(courseId) {
      const exams = await this.getMockExams(courseId);
      if (exams.length > 0) return exams[0];
      return this.generateMockExam(courseId, {
        period: "midterm",
        difficulty: "sample_match",
        questionCount: 10,
        followSampleExam: true,
      });
    },

    async streamAgentChat(courseId, message, activeNodeIds, onEvent, options) {
      let res: Response;
      try {
        res = await fetchImpl(`${baseUrl}/api/v1/courses/${encodeURIComponent(courseId)}/chat/stream`, {
          method: "POST",
          headers: buildHeaders({ "Content-Type": "application/json", Accept: "text/event-stream" }),
          body: JSON.stringify({
            sessionId: options?.sessionId,
            channel: options?.channel ?? "agent_orb",
            message,
            activeNodeIds,
          }),
        });
      } catch (err) {
        const netErr = new ApiClientError(
          err instanceof Error ? err.message : "Network request failed",
          { status: 0, code: "NETWORK_ERROR" }
        );
        onEvent({
          type: "error",
          code: netErr.code,
          message: formatApiErrorMessage(netErr),
          recoverable: true,
        });
        throw netErr;
      }

      if (!res.ok) {
        const apiErr = await parseErrorResponse(res);
        onEvent({
          type: "error",
          code: apiErr.code,
          message: formatApiErrorMessage(apiErr),
          recoverable: apiErr.code !== "BUDGET_EXCEEDED",
        });
        throw apiErr;
      }

      if (!res.body) return;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const emitFrame = (frame: string) => {
        const dataLines = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.replace(/^data:\s?/, ""));
        const payload = dataLines.join("\n").trim();
        if (!payload || payload === "[DONE]") return;
        const parsed = parseAgentStreamEvent(payload);
        if (parsed) onEvent(parsed);
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          emitFrame(frame);
        }
      }
      if (buffer.trim()) {
        emitFrame(buffer);
      }
    },

    async confirmProposal(proposalId) {
      return requestJson<{ ok: boolean; alreadyCommitted?: boolean }>(
        `/api/v1/proposals/${encodeURIComponent(proposalId)}/confirm`,
        { method: "POST" }
      );
    },

    async rejectProposal(proposalId) {
      return requestJson<{ ok: boolean }>(
        `/api/v1/proposals/${encodeURIComponent(proposalId)}/reject`,
        { method: "POST" }
      );
    },

    async runSocraticSnap(courseId, payload) {
      const form = new FormData();
      form.append("problemStatement", payload.problemStatement);
      if (payload.codeText) form.append("codeText", payload.codeText);
      if (payload.conceptNodeId) form.append("conceptNodeId", payload.conceptNodeId);
      if (payload.imageFile) {
        const filename =
          typeof File !== "undefined" && payload.imageFile instanceof File
            ? payload.imageFile.name
            : payload.imagePreviewName ?? "snap.jpg";
        form.append("image", payload.imageFile, filename);
      }
      return requestJson<SocraticSnapResult>(
        `/api/v1/courses/${encodeURIComponent(courseId)}/socratic-snap`,
        {
          method: "POST",
          body: form,
        }
      );
    },

    async getFlashcards(courseId) {
      const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : "";
      return requestJson<Flashcard[]>(`/api/v1/flashcards/due${qs}`);
    },

    async generateFlashcards(courseId, payload) {
      return requestJson<Flashcard[]>(
        `/api/v1/courses/${encodeURIComponent(courseId)}/flashcards/generate`,
        {
          method: "POST",
          body: JSON.stringify(payload ?? {}),
        }
      );
    },

    async reviewFlashcard(cardId, rating) {
      return requestJson<{ nextIntervalDays: number; stability: number; difficulty: number }>(
        `/api/v1/flashcards/${encodeURIComponent(cardId)}/review`,
        {
          method: "POST",
          body: JSON.stringify({ rating }),
        }
      );
    },

    async getGamificationSummary() {
      return requestJson<GamificationSummary>("/api/v1/gamification/summary");
    },

    async logFocusMinutes(minutes) {
      return requestJson<{ focusMinutes: number; streakDays?: number }>(
        "/api/v1/gamification/focus-log",
        {
          method: "POST",
          body: JSON.stringify({ minutes }),
        }
      );
    },

    async getSchedules(courseId) {
      const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : "";
      return requestJson<ScheduleItem[]>(`/api/v1/calendar/schedules${qs}`);
    },

    async autoPlanSchedule(courseId) {
      return requestJson<ScheduleItem[]>(
        `/api/v1/courses/${encodeURIComponent(courseId)}/calendar/auto-plan`,
        { method: "POST" }
      );
    },

    async updateScheduleStatus(scheduleId, status) {
      return requestJson<ScheduleItem>(
        `/api/v1/calendar/schedules/${encodeURIComponent(scheduleId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }
      );
    },

    async repairMermaid(brokenCode, parserError) {
      return requestJson<{ repairedCode: string }>("/api/v1/mermaid/repair", {
        method: "POST",
        body: JSON.stringify({ brokenCode, parserError }),
      });
    },
  };
}

export const httpStudyService: StudyApiClient = createHttpStudyService();
export const studyApi: StudyApiClient = USE_MOCK ? mockStudyService : httpStudyService;
export const isMockMode = USE_MOCK;
