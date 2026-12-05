"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  BatchUploadResult,
  CalendarEvent,
  CalendarEventType,
  Course,
  CourseGraph,
  DocType,
  DocumentItem,
  ExamDnaReport,
  Flashcard,
  GoogleCalendarSyncResponse,
  HealthResponse,
  JournalEntry,
  JournalEntryType,
  MockExam,
  ScheduleItem,
  UploadDocType,
  UserProfile,
  computeHeatmapColor,
} from "@/contracts/api";
import {
  UploadFileInput,
  formatApiErrorMessage,
  isMockMode,
  setAuthToken,
  studyApi,
} from "@/services/api-client";
import { hasActiveIngestion, isDocumentInProgress } from "@/lib/live-helpers";

export type WorkspaceTab =
  | "dashboard" // Tab 1: Lịch lớn + Sự kiện sắp tới + Progress tổng thể
  | "plans" // Tab 2: Lịch & Kế hoạch (Trái: từng môn | Phải: Tasks + Lọc theo môn)
  | "workspace" // Tab 3: Workspace học tập (Pomodoro + AI Agent + Bài giảng tổng hợp + Pop-up Quiz 4 câu)
  | "exam-studio" // Tab 4: Set Đề Thi AI (theo môn, Giữa kỳ / Cuối kỳ, tùy chỉnh dung lượng & độ khó)
  | "database" // Tab 5: Database hợp nhất (GraphView + Tải Folder/File tự nhận diện + Tra cứu + Exam DNA)
  | "daily-review" // Tab 6: Ôn tập chủ động hàng ngày (Daily Quest + Active Recall + Huy hiệu)
  | "qna" // Tab 7: QnA đa phương thức dạng Gemini
  | "config"; // Tab 8: Hồ sơ & Chuyên ngành

interface WorkspaceContextValue {
  isAuthenticated: boolean;
  health: HealthResponse | null;
  profile: UserProfile | null;
  courses: Course[];
  activeCourseId: string;
  activeCourse: Course | undefined;
  activeTab: WorkspaceTab;
  activeWorkspaceTaskId: string | null;
  isAgentOpen: boolean;
  hasAgentNotification: boolean;
  documents: DocumentItem[];
  graph: CourseGraph | null;
  allGraphs: Record<string, CourseGraph>;
  examDna: ExamDnaReport | null;
  flashcards: Flashcard[];
  allFlashcards: Flashcard[];
  mockExam: MockExam | null;
  schedules: ScheduleItem[];
  allSchedules: ScheduleItem[];
  calendarEvents: CalendarEvent[];
  journals: JournalEntry[];
  highlightedNodeIds: string[];
  selectedNodeId: string | null;
  pendingChatPrompt: string | null;
  toastMessage: string | null;
  streakDays: number;
  dailyFocusMinutes: number;
  dailyRecallCompleted: number;
  dailyRecallGoal: number;

  login: (email?: string) => void;
  registerAccount: (payload: {
    email: string;
    password: string;
    displayName: string;
    major: string;
    academicYear: number;
    targetGpa: number;
    backgroundSummary: string;
    initialJournalNote?: string;
  }) => Promise<void>;
  logout: () => void;
  createCalendarEvent: (payload: {
    courseId?: string | null;
    eventDate: string;
    eventTime: string;
    endTime?: string | null;
    title: string;
    description?: string;
    eventType: CalendarEventType;
  }) => Promise<void>;
  updateCalendarEvent: (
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
  ) => Promise<void>;
  deleteCalendarEvent: (eventId: string) => Promise<void>;
  syncGoogleCalendar: (connectDemo?: boolean) => Promise<GoogleCalendarSyncResponse>;
  addJournalEntry: (payload: {
    courseId?: string | null;
    mockExamId?: string | null;
    entryType: JournalEntryType;
    title: string;
    contentMd: string;
    scoreSnapshot?: number | null;
    confidenceLevel?: number | null;
    mistakeTags?: string[];
  }) => Promise<void>;
  deleteJournalEntry: (journalId: string) => Promise<void>;
  refreshJournals: () => Promise<void>;
  setActiveCourseId: (id: string) => void;
  setActiveTab: (tab: WorkspaceTab) => void;
  openTaskInWorkspace: (taskId: string, courseId?: string) => void;
  closeWorkspaceTask: () => void;
  setIsAgentOpen: (open: boolean) => void;
  setSelectedNodeId: (id: string | null) => void;
  highlightNodes: (nodeIds: string[], switchToDatabase?: boolean) => void;
  triggerChatPrompt: (prompt: string) => void;
  clearPendingChatPrompt: () => void;
  showToast: (msg: string) => void;
  updateProfileState: (next: UserProfile) => Promise<void>;
  uploadCourseDocument: (file: UploadFileInput, docType: DocType) => Promise<DocumentItem>;
  uploadCourseDocumentBatch: (
    files: UploadFileInput[],
    docType?: UploadDocType
  ) => Promise<BatchUploadResult>;
  retryCourseDocument: (docId: string) => Promise<DocumentItem | null>;
  updateNodeMastery: (nodeId: string, attemptScore: number, alpha?: number) => void;
  addScheduleItemsFromProposal: (
    proposalId: string,
    items: Omit<ScheduleItem, "id" | "status" | "proposalId" | "priorityBreakdown">[]
  ) => void;
  addFlashcardsFromProposal: (
    courseId: string,
    conceptNodeId: string | null,
    conceptLabel: string,
    cards: Array<{ front: string; back: string; citation?: string }>
  ) => void;
  toggleScheduleStatus: (scheduleId: string) => void;
  markScheduleDone: (scheduleId: string) => void;
  recordTokenCost: (estimatedUsd: number) => void;
  addFocusMinutes: (minutes: number) => void;
  incrementDailyRecall: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  // Show animated Login Screen first so the team can experience & evaluate the full aesthetic flow
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [activeCourseId, setActiveCourseId] = useState<string>(isMockMode ? "co2003" : "");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("dashboard");
  const [activeWorkspaceTaskId, setActiveWorkspaceTaskId] = useState<string | null>(null);
  const [isAgentOpen, setIsAgentOpen] = useState<boolean>(false);
  const [hasAgentNotification, setHasAgentNotification] = useState<boolean>(true);

  const [documentsByCourse, setDocumentsByCourse] = useState<Record<string, DocumentItem[]>>({});
  const [graphsByCourse, setGraphsByCourse] = useState<Record<string, CourseGraph>>({});
  const [examDnaByCourse, setExamDnaByCourse] = useState<Record<string, ExamDnaReport>>({});
  const [flashcardsByCourse, setFlashcardsByCourse] = useState<Record<string, Flashcard[]>>({});
  const [mockByCourse, setMockByCourse] = useState<Record<string, MockExam>>({});
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);

  const [highlightedNodeIds, setHighlightedNodeIds] = useState<string[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [streakDays, setStreakDays] = useState<number>(12);
  const [dailyFocusMinutes, setDailyFocusMinutes] = useState<number>(75);
  const [dailyRecallCompleted, setDailyRecallCompleted] = useState<number>(2);
  const dailyRecallGoal = 5;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const hydrateWorkspaceData = async () => {
    try {
      const [hRes, pRes, cRes, schRes, evsRes, jrsRes] = await Promise.allSettled([
        studyApi.getHealth(),
        studyApi.getProfile(),
        studyApi.getCourses(),
        studyApi.getSchedules(),
        studyApi.getCalendarEvents(),
        studyApi.getJournals(),
      ]);

      if (hRes.status === "fulfilled") setHealth(hRes.value);
      if (pRes.status === "fulfilled") setProfile(pRes.value);
      const loadedCourses = cRes.status === "fulfilled" ? cRes.value : [];
      if (cRes.status === "fulfilled") {
        setCourses(loadedCourses);
        if (loadedCourses.length > 0 && !loadedCourses.some((x) => x.id === activeCourseId)) {
          setActiveCourseId(loadedCourses[0].id);
        }
      }
      if (schRes.status === "fulfilled") setSchedules(schRes.value);
      if (evsRes.status === "fulfilled") setCalendarEvents(evsRes.value);
      if (jrsRes.status === "fulfilled") setJournals(jrsRes.value);

      const loadedDocs: Record<string, DocumentItem[]> = {};
      const loadedGraphs: Record<string, CourseGraph> = {};
      const loadedDna: Record<string, ExamDnaReport> = {};
      const loadedFcs: Record<string, Flashcard[]> = {};
      const loadedMocks: Record<string, MockExam> = {};

      await Promise.all(
        loadedCourses.map(async (course) => {
          const [docsR, gR, dnaR, fcsR, mockR] = await Promise.allSettled([
            studyApi.getDocuments(course.id),
            studyApi.getCourseGraph(course.id),
            studyApi.getExamDna(course.id),
            studyApi.getFlashcards(course.id),
            studyApi.getMockExam(course.id),
          ]);
          if (docsR.status === "fulfilled") loadedDocs[course.id] = docsR.value;
          if (gR.status === "fulfilled") loadedGraphs[course.id] = gR.value;
          if (dnaR.status === "fulfilled") loadedDna[course.id] = dnaR.value;
          if (fcsR.status === "fulfilled") loadedFcs[course.id] = fcsR.value;
          if (mockR.status === "fulfilled") loadedMocks[course.id] = mockR.value;
        })
      );

      setDocumentsByCourse(loadedDocs);
      setGraphsByCourse(loadedGraphs);
      setExamDnaByCourse(loadedDna);
      setFlashcardsByCourse(loadedFcs);
      setMockByCourse(loadedMocks);
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  useEffect(() => {
    void hydrateWorkspaceData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatic Live Ingestion Polling (UPLOADED -> PARSING -> EMBEDDING -> GRAPH -> READY)
  const activeCourseDocs = documentsByCourse[activeCourseId] ?? [];
  const shouldPollIngestion = !isMockMode && isAuthenticated && hasActiveIngestion(activeCourseDocs);

  useEffect(() => {
    if (!shouldPollIngestion) return;
    let cancelled = false;
    const pollId = window.setInterval(async () => {
      try {
        const latestDocs = await studyApi.getDocuments(activeCourseId);
        if (cancelled) return;

        let becameReady = false;
        setDocumentsByCourse((prev) => {
          const prevDocs = prev[activeCourseId] ?? [];
          const prevStatusMap = new Map(prevDocs.map((d) => [d.id, d.status]));
          becameReady = latestDocs.some(
            (d) => d.status === "READY" && prevStatusMap.has(d.id) && isDocumentInProgress(prevStatusMap.get(d.id)!)
          );
          return { ...prev, [activeCourseId]: latestDocs };
        });

        if (becameReady) {
          const [gR, dnaR] = await Promise.allSettled([
            studyApi.getCourseGraph(activeCourseId),
            studyApi.getExamDna(activeCourseId),
          ]);
          if (!cancelled && gR.status === "fulfilled") {
            setGraphsByCourse((prev) => ({ ...prev, [activeCourseId]: gR.value }));
          }
          if (!cancelled && dnaR.status === "fulfilled") {
            setExamDnaByCourse((prev) => ({ ...prev, [activeCourseId]: dnaR.value }));
          }
          showToast("Tài liệu đã xử lý xong — Bản đồ Tri thức & Exam DNA đã được cập nhật!");
        }
      } catch {
        // Silent retry on transient polling errors
      }
    }, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
    };
  }, [shouldPollIngestion, activeCourseId]);

  const login = (email?: string) => {
    const targetEmail = email ?? profile?.email ?? "sinh.vien@hcmut.edu.vn";
    if (email && profile) {
      setProfile({ ...profile, email });
    }
    setIsAuthenticated(true);
    setActiveTab("dashboard");
    showToast("Chào mừng trở lại Canderes Second Brain!");
    if (!isMockMode) {
      void studyApi
        .login(targetEmail)
        .then(() => hydrateWorkspaceData())
        .catch((err) => showToast(formatApiErrorMessage(err)));
    }
  };

  const registerAccount = async (payload: {
    email: string;
    password: string;
    displayName: string;
    major: string;
    academicYear: number;
    targetGpa: number;
    backgroundSummary: string;
    initialJournalNote?: string;
  }) => {
    try {
      const res = await studyApi.register(payload);
      setProfile((prev) => ({
        userId: res.user.id,
        displayName: payload.displayName,
        email: payload.email,
        major: payload.major,
        academicYear: payload.academicYear,
        targetGpa: payload.targetGpa,
        onboardingCompleted: true,
        backgroundSummary: payload.backgroundSummary,
        googleCalendarConnected: prev?.googleCalendarConnected ?? false,
        learningStyle: null,
        semanticContext: prev?.semanticContext ?? { preferredLanguage: "vi" },
      }));
      const refreshedJournals = await studyApi.getJournals();
      setJournals(refreshedJournals);
      setIsAuthenticated(true);
      setActiveTab("dashboard");
      showToast("Đã khởi tạo hồ sơ & nhật ký ban đầu cho Second Brain của bạn!");
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  const createCalendarEvent = async (payload: {
    courseId?: string | null;
    eventDate: string;
    eventTime: string;
    endTime?: string | null;
    title: string;
    description?: string;
    eventType: CalendarEventType;
  }) => {
    try {
      const created = await studyApi.createCalendarEvent(payload);
      const course = courses.find((c) => c.id === payload.courseId);
      const enriched: CalendarEvent = {
        ...created,
        courseCode:
          created.courseCode ?? course?.code ?? (payload.eventType === "personal" ? "CÁ NHÂN" : "LỊCH"),
      };
      setCalendarEvents((prev) => [enriched, ...prev]);
      showToast(`Đã thêm "${enriched.title}" vào lịch cục bộ!`);
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  const updateCalendarEvent = async (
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
  ) => {
    try {
      const updated = await studyApi.updateCalendarEvent(eventId, payload);
      const course = courses.find((c) => c.id === updated.courseId);
      const enriched: CalendarEvent = {
        ...updated,
        courseCode:
          updated.courseCode ?? course?.code ?? (updated.eventType === "personal" ? "CÁ NHÂN" : "LỊCH"),
      };
      setCalendarEvents((prev) => prev.map((ev) => (ev.id === eventId ? enriched : ev)));
      showToast(`Đã cập nhật sự kiện "${enriched.title}"!`);
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  const deleteCalendarEvent = async (eventId: string) => {
    try {
      await studyApi.deleteCalendarEvent(eventId);
      setCalendarEvents((prev) => prev.filter((e) => e.id !== eventId));
      showToast("Đã xóa sự kiện khỏi lịch.");
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  const syncGoogleCalendar = async (connectDemo = false) => {
    const res = await studyApi.syncGoogleCalendar(
      connectDemo ? { accessToken: "demo-google-oauth-token", calendarId: "primary" } : {}
    );
    if (res.connected) {
      setProfile((prev) => (prev ? { ...prev, googleCalendarConnected: true } : prev));
      const refreshed = await studyApi.getCalendarEvents();
      setCalendarEvents(refreshed);
    }
    showToast(res.message);
    return res;
  };

  const addJournalEntry = async (payload: {
    courseId?: string | null;
    mockExamId?: string | null;
    entryType: JournalEntryType;
    title: string;
    contentMd: string;
    scoreSnapshot?: number | null;
    confidenceLevel?: number | null;
    mistakeTags?: string[];
  }) => {
    try {
      const created = await studyApi.createJournal(payload);
      setJournals((prev) => [created, ...prev]);
      showToast("Đã lưu mục Nhật ký mới!");
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  const deleteJournalEntry = async (journalId: string) => {
    try {
      await studyApi.deleteJournal(journalId);
      setJournals((prev) => prev.filter((j) => j.id !== journalId));
      showToast("Đã xóa mục nhật ký.");
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  const refreshJournals = async () => {
    try {
      const latest = await studyApi.getJournals();
      setJournals(latest);
    } catch {
      // Keep current journals if backend is offline
    }
  };

  const logout = () => {
    setAuthToken(null);
    setIsAuthenticated(false);
    setIsAgentOpen(false);
    setActiveWorkspaceTaskId(null);
  };

  const openTaskInWorkspace = (taskId: string, courseId?: string) => {
    if (courseId) setActiveCourseId(courseId);
    setActiveWorkspaceTaskId(taskId);
    setActiveTab("workspace");
    setIsAgentOpen(false);
  };

  const closeWorkspaceTask = () => {
    setActiveWorkspaceTaskId(null);
  };

  const highlightNodes = (nodeIds: string[], switchToDatabase = true) => {
    setHighlightedNodeIds(nodeIds);
    if (switchToDatabase) setActiveTab("database");
  };

  const triggerChatPrompt = (prompt: string) => {
    setIsAgentOpen(true);
    setHasAgentNotification(false);
    setPendingChatPrompt(prompt);
  };

  const clearPendingChatPrompt = () => setPendingChatPrompt(null);

  const handleSetAgentOpen = (open: boolean) => {
    setIsAgentOpen(open);
    if (open) setHasAgentNotification(false);
  };

  const updateProfileState = async (next: UserProfile) => {
    try {
      const saved = await studyApi.updateProfile(next);
      setProfile(saved);
      showToast("Đã lưu hồ sơ & ngữ cảnh học tập của bạn!");
    } catch (err) {
      showToast(formatApiErrorMessage(err));
    }
  };

  const uploadCourseDocument = async (file: UploadFileInput, docType: DocType) => {
    const res = await studyApi.uploadDocument(activeCourseId, file, docType, (progressDoc) => {
      setDocumentsByCourse((prev) => {
        const list = prev[activeCourseId] ?? [];
        const exists = list.some((d) => d.id === progressDoc.id);
        return {
          ...prev,
          [activeCourseId]: exists
            ? list.map((d) => (d.id === progressDoc.id ? progressDoc : d))
            : [progressDoc, ...list],
        };
      });
    });

    // Live-update GraphView directly when a new slide or exam is uploaded!
    if (!res.deduplicated) {
      setGraphsByCourse((prev) => {
        const current = prev[activeCourseId];
        if (!current) return prev;
        if (docType === "exam") {
          // Boost exam weights on nodes to visibly reflect Exam DNA update right on Graph
          return {
            ...prev,
            [activeCourseId]: {
              ...current,
              nodes: current.nodes.map((n, i) =>
                i % 2 === 0
                  ? { ...n, examWeight: Math.min(0.45, Number((n.examWeight + 0.05).toFixed(2))), isExamHotspot: true }
                  : n
              ),
            },
          };
        }

        const newNodeId = `n-doc-${Date.now()}`;
        const label = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").slice(0, 32);
        const anchor = current.nodes[current.nodes.length - 1];
        const nextNode = {
          id: newNodeId,
          courseId: activeCourseId,
          conceptKey: label.toLowerCase().replace(/\s+/g, "_"),
          label,
          summary: `Khái niệm mới được trích xuất tự động từ "${file.name}" (${res.pageCount} trang).`,
          chapter: "Học liệu mới cập nhật",
          examWeight: 0.24,
          isExamHotspot: true,
          masteryScore: 0.35,
          heatmapColor: "red" as const,
          attemptsCount: 0,
          sourceCitations: [{ file: file.name, pages: [1, 4] }],
          position: { x: (anchor?.position.x ?? 400) + 270, y: (anchor?.position.y ?? 160) + 40 },
        };
        const nextEdge = anchor
          ? [
              {
                id: `e-doc-${Date.now()}`,
                sourceNodeId: anchor.id,
                targetNodeId: newNodeId,
                edgeType: "RELATED" as const,
                weight: 0.9,
              },
            ]
          : [];

        setHighlightedNodeIds([newNodeId]);
        return {
          ...prev,
          [activeCourseId]: {
            ...current,
            nodes: [...current.nodes, nextNode],
            edges: [...current.edges, ...nextEdge],
          },
        };
      });
      showToast(
        docType === "exam"
          ? `Đã phân tích đề thi "${res.filename}" & cập nhật trọng tâm trực tiếp trên Graph!`
          : `Đã đồng bộ "${res.filename}" & thêm node mới trực tiếp vào Graph!`
      );
    } else {
      showToast(`Tài liệu "${res.filename}" đã có sẵn trong Database.`);
    }

    return res;
  };

  const uploadCourseDocumentBatch = async (
    files: UploadFileInput[],
    docType: UploadDocType = "auto"
  ): Promise<BatchUploadResult> => {
    const batchResult = await studyApi.uploadDocumentBatch(activeCourseId, files, docType);

    if (batchResult.items.length > 0) {
      setDocumentsByCourse((prev) => {
        const current = prev[activeCourseId] ?? [];
        const byId = new Map(current.map((d) => [d.id, d]));
        for (const item of batchResult.items) {
          byId.set(item.id, item);
        }
        return {
          ...prev,
          [activeCourseId]: [...batchResult.items, ...current.filter((d) => !batchResult.items.some((x) => x.id === d.id))],
        };
      });

      if (isMockMode) {
        for (const item of batchResult.items) {
          if (item.deduplicated) continue;
          const resolvedType = item.detectedDocType ?? item.docType;
          setGraphsByCourse((prev) => {
            const current = prev[activeCourseId];
            if (!current) return prev;
            if (resolvedType === "exam") {
              return {
                ...prev,
                [activeCourseId]: {
                  ...current,
                  nodes: current.nodes.map((n, i) =>
                    i % 2 === 0
                      ? { ...n, examWeight: Math.min(0.45, Number((n.examWeight + 0.05).toFixed(2))), isExamHotspot: true }
                      : n
                  ),
                },
              };
            }
            const newNodeId = `n-doc-${item.id}`;
            if (current.nodes.some((n) => n.id === newNodeId)) return prev;
            const label = item.filename.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").slice(0, 32);
            const anchor = current.nodes[current.nodes.length - 1];
            return {
              ...prev,
              [activeCourseId]: {
                ...current,
                nodes: [
                  ...current.nodes,
                  {
                    id: newNodeId,
                    courseId: activeCourseId,
                    conceptKey: label.toLowerCase().replace(/\s+/g, "_"),
                    label,
                    summary: `Khái niệm mới được trích xuất tự động từ "${item.filename}" (${item.pageCount} trang).`,
                    chapter: "Học liệu mới cập nhật",
                    examWeight: 0.24,
                    isExamHotspot: true,
                    masteryScore: 0.35,
                    heatmapColor: "red" as const,
                    attemptsCount: 0,
                    sourceCitations: [{ file: item.filename, pages: [1, 4] }],
                    position: { x: (anchor?.position.x ?? 400) + 270, y: (anchor?.position.y ?? 160) + 40 },
                  },
                ],
                edges: anchor
                  ? [
                      ...current.edges,
                      {
                        id: `e-doc-${item.id}`,
                        sourceNodeId: anchor.id,
                        targetNodeId: newNodeId,
                        edgeType: "RELATED" as const,
                        weight: 0.9,
                      },
                    ]
                  : current.edges,
              },
            };
          });
        }
      }
    }

    return batchResult;
  };

  const retryCourseDocument = async (docId: string): Promise<DocumentItem | null> => {
    try {
      const retried = await studyApi.retryDocument(activeCourseId, docId);
      setDocumentsByCourse((prev) => ({
        ...prev,
        [activeCourseId]: (prev[activeCourseId] ?? []).map((d) => (d.id === docId ? retried : d)),
      }));
      showToast(`Đã gửi yêu cầu xử lý lại "${retried.filename}".`);
      return retried;
    } catch (err) {
      showToast(formatApiErrorMessage(err));
      return null;
    }
  };

  const updateNodeMastery = (nodeId: string, attemptScore: number, alpha = 0.35) => {
    setGraphsByCourse((prev) => {
      const nextMap = { ...prev };
      for (const cId of Object.keys(nextMap)) {
        const current = nextMap[cId];
        if (!current.nodes.some((n) => n.id === nodeId)) continue;
        nextMap[cId] = {
          ...current,
          nodes: current.nodes.map((node) => {
            if (node.id !== nodeId) return node;
            const nextScore = Number(
              Math.min(1, Math.max(0, (1 - alpha) * node.masteryScore + alpha * attemptScore)).toFixed(2)
            );
            return {
              ...node,
              masteryScore: nextScore,
              heatmapColor: computeHeatmapColor(nextScore),
              attemptsCount: node.attemptsCount + 1,
            };
          }),
        };
      }
      return nextMap;
    });
  };

  const addScheduleItemsFromProposal = (
    proposalId: string,
    items: Omit<ScheduleItem, "id" | "status" | "proposalId" | "priorityBreakdown">[]
  ) => {
    setSchedules((prev) => {
      if (prev.some((s) => s.proposalId?.startsWith(proposalId))) return prev;
      const created: ScheduleItem[] = items.map((item, idx) => ({
        ...item,
        id: `sch-${Date.now()}-${idx}`,
        status: "PLANNED",
        proposalId: `${proposalId}-${idx}`,
        priorityBreakdown: { examWeight: 0.34, masteryGap: 0.62, urgency: 1.5 },
      }));
      return [...created, ...prev];
    });
    showToast(`Đã thêm ${items.length} nhiệm vụ học vào Kế hoạch!`);
  };

  const addFlashcardsFromProposal = (
    courseId: string,
    conceptNodeId: string | null,
    conceptLabel: string,
    cards: Array<{ front: string; back: string; citation?: string }>
  ) => {
    const created: Flashcard[] = cards.map((c, idx) => ({
      id: `fc-new-${Date.now()}-${idx}`,
      courseId,
      conceptNodeId,
      conceptLabel,
      front: c.front,
      back: c.back,
      citation: c.citation ?? null,
      fsrsState: { stability: 0.5, difficulty: 5.5, retrievability: 1.0, reps: 0, lapses: 0, state: "NEW" },
      dueAt: new Date().toISOString(),
    }));
    setFlashcardsByCourse((prev) => ({
      ...prev,
      [courseId]: [...created, ...(prev[courseId] ?? [])],
    }));
    showToast(`Đã bổ sung ${created.length} câu hỏi Active Recall mới!`);
  };

  const toggleScheduleStatus = (scheduleId: string) => {
    const target = schedules.find((s) => s.id === scheduleId);
    const nextStatus: ScheduleItem["status"] = target?.status === "DONE" ? "PLANNED" : "DONE";
    setSchedules((prev) =>
      prev.map((item) => (item.id === scheduleId ? { ...item, status: nextStatus } : item))
    );
    if (!isMockMode) {
      void studyApi
        .updateScheduleStatus(scheduleId, nextStatus)
        .then(() => {
          if (nextStatus === "DONE") void refreshJournals();
        })
        .catch((err) => showToast(formatApiErrorMessage(err)));
    }
  };

  const markScheduleDone = (scheduleId: string) => {
    const target = schedules.find((s) => s.id === scheduleId);
    setSchedules((prev) =>
      prev.map((item) => (item.id === scheduleId ? { ...item, status: "DONE" } : item))
    );
    if (!isMockMode) {
      void studyApi
        .updateScheduleStatus(scheduleId, "DONE")
        .then(() => refreshJournals())
        .catch((err) => showToast(formatApiErrorMessage(err)));
      return;
    }
    if (target && target.status !== "DONE") {
      void addJournalEntry({
        courseId: target.courseId,
        entryType: "milestone",
        title: `Hoàn thành phiên học: ${target.title}`,
        contentMd: `Đã tự động ghi nhận hoàn tất nhiệm vụ học tập (${target.durationMinutes} phút) thuộc lộ trình môn ${target.courseId.toUpperCase()}.`,
        confidenceLevel: 4,
        mistakeTags: [],
      });
    }
  };

  const recordTokenCost = (estimatedUsd: number) => {
    setHealth((prev) => {
      if (!prev) return prev;
      const nextUsed = Number((prev.budgetUsedUsd + estimatedUsd).toFixed(4));
      return {
        ...prev,
        budgetUsedUsd: nextUsed,
        budgetTier: nextUsed >= 4.5 ? "HARD_LOCK" : nextUsed >= 3.5 ? "DEGRADED_LITE" : "NORMAL",
      };
    });
  };

  const addFocusMinutes = (minutes: number) => {
    setDailyFocusMinutes((prev) => prev + minutes);
    showToast(`Hoàn thành phiên Pomodoro +${minutes} phút tập trung!`);
  };

  const incrementDailyRecall = () => {
    setDailyRecallCompleted((prev) => {
      const next = prev + 1;
      if (next === dailyRecallGoal) {
        setStreakDays((s) => s + 1);
        showToast("🎉 Hoàn thành nhiệm vụ Active Recall hôm nay! +1 ngày Streak!");
      }
      return next;
    });
  };

  const allFlashcards = useMemo(
    () => Object.values(flashcardsByCourse).flat(),
    [flashcardsByCourse]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      isAuthenticated,
      health,
      profile,
      courses,
      activeCourseId,
      activeCourse: courses.find((c) => c.id === activeCourseId),
      activeTab,
      activeWorkspaceTaskId,
      isAgentOpen,
      hasAgentNotification,
      documents: documentsByCourse[activeCourseId] ?? [],
      graph: graphsByCourse[activeCourseId] ?? null,
      allGraphs: graphsByCourse,
      examDna: examDnaByCourse[activeCourseId] ?? null,
      flashcards: flashcardsByCourse[activeCourseId] ?? [],
      allFlashcards,
      mockExam: mockByCourse[activeCourseId] ?? null,
      schedules: schedules.filter((s) => s.courseId === activeCourseId),
      allSchedules: schedules,
      calendarEvents,
      journals,
      highlightedNodeIds,
      selectedNodeId,
      pendingChatPrompt,
      toastMessage,
      streakDays,
      dailyFocusMinutes,
      dailyRecallCompleted,
      dailyRecallGoal,
      login,
      registerAccount,
      logout,
      createCalendarEvent,
      updateCalendarEvent,
      deleteCalendarEvent,
      syncGoogleCalendar,
      addJournalEntry,
      deleteJournalEntry,
      refreshJournals,
      setActiveCourseId,
      setActiveTab,
      openTaskInWorkspace,
      closeWorkspaceTask,
      setIsAgentOpen: handleSetAgentOpen,
      setSelectedNodeId,
      highlightNodes,
      triggerChatPrompt,
      clearPendingChatPrompt,
      showToast,
      updateProfileState,
      uploadCourseDocument,
      uploadCourseDocumentBatch,
      retryCourseDocument,
      updateNodeMastery,
      addScheduleItemsFromProposal,
      addFlashcardsFromProposal,
      toggleScheduleStatus,
      markScheduleDone,
      recordTokenCost,
      addFocusMinutes,
      incrementDailyRecall,
    }),
    [
      isAuthenticated,
      health,
      profile,
      courses,
      activeCourseId,
      activeTab,
      activeWorkspaceTaskId,
      isAgentOpen,
      hasAgentNotification,
      documentsByCourse,
      graphsByCourse,
      examDnaByCourse,
      flashcardsByCourse,
      allFlashcards,
      mockByCourse,
      schedules,
      calendarEvents,
      journals,
      highlightedNodeIds,
      selectedNodeId,
      pendingChatPrompt,
      toastMessage,
      streakDays,
      dailyFocusMinutes,
      dailyRecallCompleted,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within WorkspaceProvider");
  return ctx;
}
