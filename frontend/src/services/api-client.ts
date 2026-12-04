import {
  Course,
  CourseGraph,
  DocType,
  DocumentItem,
  ExamDnaReport,
  Flashcard,
  HealthResponse,
  MockExam,
  ScheduleItem,
  SearchChunk,
  SocraticSnapResult,
  UserProfile,
} from "@/contracts/api";
import { AgentStreamEvent, parseAgentStreamEvent } from "@/contracts/sse";
import { mockStudyService } from "./mock-service";

/**
 * Clean Backend Abstraction Layer (M3 <-> M0/M1/M2).
 * Flip NEXT_PUBLIC_USE_MOCK=false to connect live to FastAPI http://localhost:8000
 * without changing a single UI component!
 */
export interface StudyApiClient {
  getHealth(): Promise<HealthResponse>;
  getProfile(): Promise<UserProfile>;
  updateProfile(profile: UserProfile): Promise<UserProfile>;
  getCourses(): Promise<Course[]>;

  // M1: Knowledge, Hybrid RAG, Graph & Exam DNA
  getDocuments(courseId: string): Promise<DocumentItem[]>;
  uploadDocument(
    courseId: string,
    file: { name: string; size: number },
    docType: DocType,
    onProgress?: (doc: DocumentItem) => void
  ): Promise<DocumentItem>;
  hybridSearch(courseId: string, query: string, topK?: number): Promise<SearchChunk[]>;
  getCourseGraph(courseId: string): Promise<CourseGraph>;
  getExamDna(courseId: string): Promise<ExamDnaReport>;

  // M2: Agent SSE, HITL Proposals, Socratic Snap, FSRS-6, Mock, Calendar, Mermaid Repair
  streamAgentChat(
    courseId: string,
    message: string,
    activeNodeIds: string[],
    onEvent: (event: AgentStreamEvent) => void
  ): Promise<void>;
  confirmProposal(proposalId: string): Promise<{ ok: boolean; alreadyCommitted?: boolean }>;
  rejectProposal(proposalId: string): Promise<{ ok: boolean }>;
  runSocraticSnap(
    courseId: string,
    payload: { problemStatement: string; codeText?: string; imagePreviewName?: string; conceptNodeId?: string }
  ): Promise<SocraticSnapResult>;
  getFlashcards(courseId: string): Promise<Flashcard[]>;
  reviewFlashcard(cardId: string, rating: 1 | 2 | 3 | 4): Promise<{ nextIntervalDays: number; stability: number; difficulty: number }>;
  getMockExam(courseId: string): Promise<MockExam>;
  getSchedules(courseId?: string): Promise<ScheduleItem[]>;
  repairMermaid(brokenCode: string, parserError: string): Promise<{ repairedCode: string }>;
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const USE_MOCK = (process.env.NEXT_PUBLIC_USE_MOCK ?? "true") !== "false";

/**
 * HTTP Client pointing directly to FastAPI Backend (M0/M1/M2) per specs/00-shared-contracts.md.
 */
const httpStudyService: StudyApiClient = {
  async getHealth() {
    const res = await fetch(`${API_BASE}/api/v1/health`);
    return res.json();
  },
  async getProfile() {
    const res = await fetch(`${API_BASE}/api/v1/profile`);
    return res.json();
  },
  async updateProfile(profile) {
    const res = await fetch(`${API_BASE}/api/v1/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    return res.json();
  },
  async getCourses() {
    const res = await fetch(`${API_BASE}/api/v1/courses`);
    return res.json();
  },
  async getDocuments(courseId) {
    const res = await fetch(`${API_BASE}/api/v1/courses/${courseId}/documents`);
    return res.json();
  },
  async uploadDocument(courseId, file, docType) {
    const form = new FormData();
    form.append("doc_type", docType);
    form.append("filename", file.name);
    const res = await fetch(`${API_BASE}/api/v1/courses/${courseId}/documents`, {
      method: "POST",
      body: form,
    });
    return res.json();
  },
  async hybridSearch(courseId, query, topK = 6) {
    const res = await fetch(`${API_BASE}/api/v1/courses/${courseId}/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, top_k: topK }),
    });
    return res.json();
  },
  async getCourseGraph(courseId) {
    const res = await fetch(`${API_BASE}/api/v1/courses/${courseId}/graph`);
    return res.json();
  },
  async getExamDna(courseId) {
    const res = await fetch(`${API_BASE}/api/v1/courses/${courseId}/exam-dna`);
    return res.json();
  },
  async streamAgentChat(courseId, message, activeNodeIds, onEvent) {
    const res = await fetch(`${API_BASE}/api/v1/courses/${courseId}/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, active_node_ids: activeNodeIds }),
    });
    if (!res.body) return;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() ?? "";
      for (const frame of lines) {
        const dataLine = frame.replace(/^data:\s*/, "").trim();
        if (!dataLine) continue;
        const parsed = parseAgentStreamEvent(dataLine);
        if (parsed) onEvent(parsed);
      }
    }
  },
  async confirmProposal(proposalId) {
    const res = await fetch(`${API_BASE}/api/v1/proposals/${proposalId}/confirm`, { method: "POST" });
    return res.json();
  },
  async rejectProposal(proposalId) {
    const res = await fetch(`${API_BASE}/api/v1/proposals/${proposalId}/reject`, { method: "POST" });
    return res.json();
  },
  async runSocraticSnap(courseId, payload) {
    const form = new FormData();
    form.append("problem_statement", payload.problemStatement);
    if (payload.codeText) form.append("code_text", payload.codeText);
    if (payload.conceptNodeId) form.append("concept_node_id", payload.conceptNodeId);
    const res = await fetch(`${API_BASE}/api/v1/courses/${courseId}/socratic-snap`, {
      method: "POST",
      body: form,
    });
    return res.json();
  },
  async getFlashcards(courseId) {
    const res = await fetch(`${API_BASE}/api/v1/courses/${courseId}/flashcards/due`);
    return res.json();
  },
  async reviewFlashcard(cardId, rating) {
    const res = await fetch(`${API_BASE}/api/v1/flashcards/${cardId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    });
    return res.json();
  },
  async getMockExam(courseId) {
    const res = await fetch(`${API_BASE}/api/v1/courses/${courseId}/mock-exams/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ focus_mode: "exam_dna", num_questions: 4 }),
    });
    return res.json();
  },
  async getSchedules() {
    const res = await fetch(`${API_BASE}/api/v1/calendar/schedules`);
    return res.json();
  },
  async repairMermaid(brokenCode, parserError) {
    const res = await fetch(`${API_BASE}/api/v1/mermaid/repair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ broken_code: brokenCode, parser_error: parserError }),
    });
    return res.json();
  },
};

export const studyApi: StudyApiClient = USE_MOCK ? mockStudyService : httpStudyService;
export const isMockMode = USE_MOCK;
