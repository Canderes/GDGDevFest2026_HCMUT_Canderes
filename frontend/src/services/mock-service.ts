import {
  CalendarEvent,
  Course,
  DocStatus,
  DocType,
  DocumentItem,
  JournalEntry,
  MockExam,
  SocraticSnapResult,
  UploadDocType,
} from "@/contracts/api";
import { AgentStreamEvent, parseAgentStreamEvent } from "@/contracts/sse";
import type { StudyApiClient } from "./api-client";
import {
  INITIAL_COURSES,
  INITIAL_DOCUMENTS,
  INITIAL_EXAM_DNA,
  INITIAL_FLASHCARDS,
  INITIAL_GRAPHS,
  INITIAL_HEALTH,
  INITIAL_JOURNALS,
  INITIAL_MOCK_EXAMS,
  INITIAL_PROFILE,
  INITIAL_SCHEDULES,
  INITIAL_SEARCH_CORPUS,
} from "./mock-data";
import { SCHOOL_EVENTS, STUDY_BADGES, TASK_LESSONS } from "./workspace-lessons";

function inferDocTypeFromFilename(filename: string): DocType {
  const lower = filename.toLowerCase();
  if (lower.includes("exam") || lower.includes("de_thi") || lower.includes("dethi") || lower.includes("giuaky") || lower.includes("cuoiky") || lower.includes("nganhangde")) {
    return "exam";
  }
  if (lower.includes("syllabus") || lower.includes("curr") || lower.includes("decuong") || lower.includes("de_cuong")) {
    return "curr";
  }
  return "slides";
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

const committedProposalIds = new Set<string>();
let mockJournalsStore: JournalEntry[] = [...INITIAL_JOURNALS];
let mockCalendarEventsStore: CalendarEvent[] = SCHOOL_EVENTS.map((ev): CalendarEvent => ({
  id: ev.id,
  courseCode: ev.courseCode,
  eventDate: ev.date,
  eventTime: ev.time,
  title: ev.title,
  description: "",
  eventType: ev.type,
  source: "local",
  syncStatus: "local_only",
}));

function emitValidated(raw: AgentStreamEvent, onEvent: (e: AgentStreamEvent) => void) {
  const validated = parseAgentStreamEvent(JSON.stringify(raw));
  if (validated) onEvent(validated);
}

export const mockStudyService: StudyApiClient = {
  async register(payload) {
    await sleep(160);
    const autoContent = `Hồ sơ khởi tạo tự động: Sinh viên năm ${payload.academicYear ?? 2} chuyên ngành ${
      payload.major ?? INITIAL_PROFILE.major
    }, mục tiêu GPA ${(payload.targetGpa ?? 3.6).toFixed(2)}/4.0.${
      payload.backgroundSummary?.trim() ? ` Bối cảnh: ${payload.backgroundSummary.trim()}` : ""
    }`;
    mockJournalsStore = [
      {
        id: `jr-${Date.now()}`,
        courseId: null,
        mockExamId: null,
        entryType: "onboarding_baseline",
        title: `Khởi tạo hồ sơ học tập — ${payload.major ?? INITIAL_PROFILE.major}`,
        contentMd: autoContent,
        scoreSnapshot: null,
        confidenceLevel: 3,
        mistakeTags: [],
        aiInsight: "Tự động theo dõi tiến bộ qua từng phiên học và đề thi.",
        createdAt: new Date().toISOString(),
      },
      ...mockJournalsStore,
    ];
    return {
      accessToken: "mock-jwt-registered",
      tokenType: "bearer",
      onboardingCompleted: true,
      user: {
        id: `user-${Date.now()}`,
        email: payload.email,
        displayName: payload.displayName,
      },
    };
  },

  async login(email) {
    await sleep(120);
    return {
      accessToken: "mock-jwt-token",
      tokenType: "bearer",
      onboardingCompleted: true,
      user: {
        id: INITIAL_PROFILE.userId,
        email: email || INITIAL_PROFILE.email,
        displayName: INITIAL_PROFILE.displayName,
      },
    };
  },

  async getHealth() {
    return INITIAL_HEALTH;
  },

  async getProfile() {
    return INITIAL_PROFILE;
  },

  async updateProfile(profile) {
    await sleep(220);
    return profile;
  },

  async completeOnboarding(payload) {
    await sleep(180);
    if (payload.initialJournalNote?.trim()) {
      mockJournalsStore = [
        {
          id: `jr-${Date.now()}`,
          courseId: null,
          mockExamId: null,
          entryType: "onboarding_baseline",
          title: "Định hướng học tập ban đầu",
          contentMd: payload.initialJournalNote.trim(),
          scoreSnapshot: null,
          confidenceLevel: 3,
          mistakeTags: [],
          aiInsight: null,
          createdAt: new Date().toISOString(),
        },
        ...mockJournalsStore,
      ];
    }
    return {
      ...INITIAL_PROFILE,
      major: payload.major,
      academicYear: payload.academicYear,
      targetGpa: payload.targetGpa,
      backgroundSummary: payload.backgroundSummary,
      onboardingCompleted: true,
    };
  },

  async getCourses() {
    return INITIAL_COURSES;
  },

  async createCourse(payload) {
    await sleep(160);
    const created: Course = {
      id: payload.code.toLowerCase().replace(/[^a-z0-9]/g, ""),
      code: payload.code,
      title: payload.title,
      semester: payload.semester ?? "HK261",
      examDate: payload.examDate ?? null,
    };
    return created;
  },

  async getCalendarEvents() {
    return [...mockCalendarEventsStore];
  },

  async createCalendarEvent(payload) {
    await sleep(120);
    const course = INITIAL_COURSES.find((c) => c.id === payload.courseId);
    const created: CalendarEvent = {
      id: `ev-${Date.now()}`,
      courseId: payload.courseId ?? null,
      courseCode: course?.code ?? (payload.eventType === "personal" ? "CÁ NHÂN" : "LỊCH"),
      eventDate: payload.eventDate,
      eventTime: payload.eventTime,
      endTime: payload.endTime ?? null,
      title: payload.title,
      description: payload.description ?? "",
      eventType: payload.eventType,
      source: "local",
      syncStatus: "local_only",
    };
    mockCalendarEventsStore = [created, ...mockCalendarEventsStore];
    return created;
  },

  async updateCalendarEvent(eventId, payload) {
    await sleep(100);
    let updated: CalendarEvent | null = null;
    mockCalendarEventsStore = mockCalendarEventsStore.map((ev) => {
      if (ev.id !== eventId) return ev;
      updated = { ...ev, ...payload };
      return updated;
    });
    if (!updated) throw new Error("Không tìm thấy sự kiện.");
    return updated;
  },

  async deleteCalendarEvent(eventId) {
    await sleep(100);
    mockCalendarEventsStore = mockCalendarEventsStore.filter((ev) => ev.id !== eventId);
  },

  async syncGoogleCalendar(payload) {
    await sleep(250);
    if (!payload?.accessToken) {
      return {
        mode: "standalone_local",
        connected: false,
        pushedCount: 0,
        pulledCount: 0,
        pendingLocalCount: mockCalendarEventsStore.length,
        message: "Đang chạy độc lập bằng cơ sở dữ liệu lịch cục bộ. Bấm kết nối Google Calendar khi muốn đồng bộ 2 chiều.",
      };
    }
    const now = new Date().toISOString();
    mockCalendarEventsStore = mockCalendarEventsStore.map((ev) => ({
      ...ev,
      syncStatus: "synced",
      externalEventId: ev.externalEventId ?? `gcal_${ev.id}`,
      lastSyncedAt: now,
    }));
    return {
      mode: "synced",
      connected: true,
      pushedCount: mockCalendarEventsStore.length,
      pulledCount: 0,
      pendingLocalCount: 0,
      message: `Đã đồng bộ ${mockCalendarEventsStore.length} sự kiện với Google Calendar (${payload.calendarId ?? "primary"}).`,
    };
  },

  async getJournals(filters) {
    return mockJournalsStore.filter((j) => {
      if (filters?.courseId && j.courseId !== filters.courseId) return false;
      if (filters?.entryType && j.entryType !== filters.entryType) return false;
      if (filters?.mockExamId && j.mockExamId !== filters.mockExamId) return false;
      return true;
    });
  },

  async createJournal(payload) {
    await sleep(120);
    const created: JournalEntry = {
      id: `jr-${Date.now()}`,
      courseId: payload.courseId ?? null,
      mockExamId: payload.mockExamId ?? null,
      entryType: payload.entryType,
      title: payload.title,
      contentMd: payload.contentMd,
      scoreSnapshot: payload.scoreSnapshot ?? null,
      confidenceLevel: payload.confidenceLevel ?? null,
      mistakeTags: payload.mistakeTags ?? [],
      aiInsight: null,
      createdAt: new Date().toISOString(),
    };
    mockJournalsStore = [created, ...mockJournalsStore];
    return created;
  },

  async deleteJournal(journalId) {
    await sleep(100);
    mockJournalsStore = mockJournalsStore.filter((j) => j.id !== journalId);
  },

  async getExamProgress(courseId) {
    const entries = mockJournalsStore
      .filter((j) => j.entryType === "exam_reflection" && (!courseId || j.courseId === courseId))
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const scored = entries.map((e) => e.scoreSnapshot).filter((v): v is number => typeof v === "number");
    const confs = entries.map((e) => e.confidenceLevel).filter((v): v is number => typeof v === "number");
    const latest = scored.length ? scored[scored.length - 1] : null;
    const prev = scored.length >= 2 ? scored[scored.length - 2] : null;
    return {
      courseId: courseId ?? null,
      totalAttempts: entries.length,
      latestScore: latest,
      previousScore: prev,
      scoreDelta: latest !== null && prev !== null ? Number((latest - prev).toFixed(2)) : null,
      averageConfidence: confs.length ? Number((confs.reduce((a, b) => a + b, 0) / confs.length).toFixed(2)) : null,
      timeline: entries.map((e) => ({
        journalId: e.id,
        courseId: e.courseId ?? null,
        mockExamId: e.mockExamId ?? null,
        title: e.title,
        scoreSnapshot: e.scoreSnapshot ?? null,
        confidenceLevel: e.confidenceLevel ?? null,
        recordedAt: e.createdAt,
      })),
    };
  },

  async getDocuments(courseId) {
    return INITIAL_DOCUMENTS[courseId] ?? [];
  },

  async uploadDocument(courseId, file, docType: UploadDocType, onProgress) {
    const resolvedDocType: DocType = docType === "auto" ? inferDocTypeFromFilename(file.name) : docType;
    const existing = INITIAL_DOCUMENTS[courseId] ?? [];
    const normalized = file.name.trim().toLowerCase();
    const fakeHash = Array.from(normalized).reduce((acc, ch) => acc + ch.charCodeAt(0).toString(16), "").slice(0, 24);

    // Simulate SHA-256 Deduplication
    const dup = existing.find((d) => d.filename.toLowerCase() === normalized);
    if (dup) {
      return { ...dup, detectedDocType: dup.docType, deduplicated: true };
    }

    const doc: DocumentItem = {
      id: `doc-${Date.now()}`,
      courseId,
      docType: resolvedDocType,
      detectedDocType: resolvedDocType,
      filename: file.name,
      sha256Hash: fakeHash.padEnd(24, "a"),
      pageCount: Math.max(4, Math.min(80, Math.round(file.size / 35000) || 16)),
      status: "UPLOADED",
      failedStep: null,
      errorMessage: null,
      deduplicated: false,
      createdAt: new Date().toISOString(),
    };

    const stages: DocStatus[] = [
      "UPLOADED",
      "PARSING_PAGES",
      "EMBEDDING_CHUNKS",
      "EXTRACTING_GRAPH",
      "READY",
    ];

    for (const stage of stages) {
      doc.status = stage;
      onProgress?.({ ...doc });
      if (stage !== "READY") await sleep(420);
    }

    return { ...doc };
  },

  async uploadDocumentBatch(courseId, files, docType = "auto") {
    const MAX_FILES = 10;
    const MAX_BYTES = 15 * 1024 * 1024;
    if (files.length === 0 || files.length > MAX_FILES) {
      throw new Error(`Mỗi đợt chỉ hỗ trợ từ 1 đến ${MAX_FILES} tệp.`);
    }
    const items: DocumentItem[] = [];
    const rejected: Array<{ index: number; filename: string; code: "FILE_TOO_LARGE"; reason: string }> = [];

    for (let idx = 0; idx < files.length; idx += 1) {
      const f = files[idx];
      if (f.size > MAX_BYTES) {
        rejected.push({
          index: idx,
          filename: f.name,
          code: "FILE_TOO_LARGE",
          reason: "Vượt giới hạn 15MB/tệp",
        });
        continue;
      }
      const uploaded = await this.uploadDocument(courseId, f, docType);
      items.push(uploaded);
    }
    return { items, rejected };
  },

  async retryDocument(courseId, docId) {
    await sleep(300);
    const existing = (INITIAL_DOCUMENTS[courseId] ?? []).find((d) => d.id === docId);
    if (existing) {
      return { ...existing, status: "READY", failedStep: null, errorMessage: null };
    }
    return {
      id: docId,
      courseId,
      docType: "slides",
      filename: "Retried_Document.pdf",
      sha256Hash: "retried00000000000000000",
      pageCount: 12,
      status: "READY",
      failedStep: null,
      errorMessage: null,
      createdAt: new Date().toISOString(),
    };
  },

  async hybridSearch(courseId, query, topK = 6) {
    await sleep(240);
    const corpus = INITIAL_SEARCH_CORPUS[courseId] ?? [];
    const normQ = stripVietnameseDiacritics(query.trim());
    if (!normQ) return corpus.slice(0, topK);

    const tokens = normQ.split(/\s+/).filter(Boolean);
    const scored = corpus
      .map((chunk) => {
        const hay = stripVietnameseDiacritics(`${chunk.sectionTitle} ${chunk.snippet} ${chunk.sourceFile}`);
        const hitCount = tokens.filter((t) => hay.includes(t)).length;
        return { chunk, hitCount };
      })
      .filter((x) => x.hitCount > 0)
      .sort((a, b) => b.hitCount - a.hitCount || b.chunk.rrfScore - a.chunk.rrfScore)
      .map((x) => x.chunk);

    return (scored.length > 0 ? scored : corpus).slice(0, topK);
  },

  async getCourseGraph(courseId) {
    return INITIAL_GRAPHS[courseId] ?? INITIAL_GRAPHS.co2003;
  },

  async getExamDna(courseId) {
    return INITIAL_EXAM_DNA[courseId] ?? INITIAL_EXAM_DNA.co2003;
  },

  async streamAgentChat(courseId, message, _activeNodeIds, onEvent) {
    const norm = stripVietnameseDiacritics(message);
    const isMermaidQuery =
      norm.includes("so do") || norm.includes("mermaid") || norm.includes("truc quan") || norm.includes("xoay");
    const isFlashcardQuery = norm.includes("flashcard") || norm.includes("the ghi nho") || norm.includes("bam");

    emitValidated({ type: "status", message: "Bounded ReAct Agent đang lập kế hoạch (tối đa 4 bước)..." }, onEvent);
    await sleep(300);

    // Step 1: Hybrid RAG Search Tool
    emitValidated(
      { type: "tool_start", tool: "search_course_rag", args: { course_id: courseId, query: message } },
      onEvent
    );
    await sleep(450);

    const citations =
      courseId === "mt1003"
        ? [
            {
              file: "Slide_Ch4_TichPhan_SuyRong.pdf",
              page: 28,
              snippet: "Tích phân suy rộng loại 2: lấy giới hạn lim khi ε → 0+ tại cận bất thường.",
            },
          ]
        : [
            {
              file: "Slide_Ch3_BST_AVL_RedBlack.pdf",
              page: 24,
              snippet: "Lệch Left-Right (BF=+2, con trái BF=-1): xoay trái tại con trái → xoay phải tại gốc.",
            },
            {
              file: "Slide_Ch3_BST_AVL_RedBlack.pdf",
              page: 35,
              snippet: "Red-Black Tree giữ Black-Height không đổi, tối đa 3 phép xoay khi xóa.",
            },
          ];

    emitValidated(
      {
        type: "tool_result",
        tool: "search_course_rag",
        ok: true,
        summary: `Hybrid RRF tìm thấy ${citations.length} đoạn trích chuẩn xác`,
      },
      onEvent
    );
    emitValidated({ type: "citation", items: citations }, onEvent);
    await sleep(320);

    // Step 2: Highlight Graph Nodes (Action-on-Canvas)
    const targetNodeIds =
      courseId === "mt1003"
        ? ["m_int", "m_improper"]
        : isFlashcardQuery
          ? ["n_hash"]
          : ["n_bst", "n_avl", "n_rbt"];

    emitValidated(
      { type: "tool_start", tool: "highlight_graph_nodes", args: { nodeIds: targetNodeIds } },
      onEvent
    );
    await sleep(300);
    emitValidated(
      {
        type: "ui_action",
        action: "HIGHLIGHT_GRAPH_NODES",
        payload: { nodeIds: targetNodeIds },
      },
      onEvent
    );
    emitValidated(
      {
        type: "tool_result",
        tool: "highlight_graph_nodes",
        ok: true,
        summary: `Đã focus & sáng đèn ${targetNodeIds.length} node trên graphView`,
      },
      onEvent
    );
    await sleep(320);

    // Step 3: Conditional Tool (Mermaid / Flashcards / Schedule HITL Proposal)
    if (isMermaidQuery) {
      emitValidated(
        { type: "tool_start", tool: "render_mermaid_diagram", args: { diagramType: "flowchart TD" } },
        onEvent
      );
      await sleep(380);
      const mermaidCode =
        courseId === "mt1003"
          ? `flowchart TD
    A["Tích phân có cận vô cực hoặc hàm không bị chặn"] --> B{"Kiểm tra điểm bất thường"}
    B -->|"Cận ∞ (Loại 1)"| C["Đặt lim b→+∞ ∫_a^b f(x)dx"]
    B -->|"Không bị chặn tại a (Loại 2)"| D["Đặt lim ε→0+ ∫_{a+ε}^b f(x)dx"]
    C --> E{"Giới hạn hữu hạn?"}
    D --> E
    E -->|"Có"| F["Hội tụ (Convergent)"]
    E -->|"Không / ±∞"| G["Phân kỳ (Divergent)"]`
          : `flowchart TD
    A["Chèn 30 → 10 → 20 vào cây AVL"] --> B["Tại gốc 30: BF = +2, Con trái 10: BF = -1"]
    B --> C["Nhận diện cấu hình lệch Left-Right (LR)"]
    C --> D["Bước 1: Xoay Trái tại node 10"]
    D --> E["Cây trở về lệch LL: 30 → 20 → 10"]
    E --> F["Bước 2: Xoay Phải tại node 30"]
    F --> G["Cây cân bằng mới: Gốc 20, Trái 10, Phải 30 (BF = 0)"]`;

      emitValidated(
        {
          type: "ui_action",
          action: "RENDER_MERMAID",
          payload: {
            title:
              courseId === "mt1003"
                ? "Sơ đồ quyết định Tích phân Suy rộng"
                : "Quy trình xử lý Lệch Left-Right (LR) trong Cây AVL",
            code: mermaidCode,
          },
        },
        onEvent
      );
      emitValidated(
        { type: "tool_result", tool: "render_mermaid_diagram", ok: true, summary: "Đã sinh sơ đồ Mermaid hợp lệ" },
        onEvent
      );
    } else if (isFlashcardQuery) {
      const proposalId = `prop-fc-${Date.now()}`;
      emitValidated(
        { type: "tool_start", tool: "propose_flashcards", args: { topic: "Bảng Băm & Xử lý Đụng độ", count: 3 } },
        onEvent
      );
      await sleep(360);
      emitValidated(
        {
          type: "ui_action",
          action: "PROPOSE_FLASHCARDS",
          payload: {
            proposalId,
            courseId,
            conceptNodeId: "n_hash",
            conceptLabel: "Bảng Băm & Xử lý Đụng độ",
            cards: [
              {
                front: "Khi nào cần thực hiện Rehashing trên bảng băm Open Addressing?",
                back: "Khi Load Factor λ = n/m vượt ngưỡng an toàn (thường 0.5–0.7), nhân đôi kích thước bảng lên số nguyên tố gần nhất và băm lại toàn bộ khóa.",
                citation: "Slide_Ch4_HashTable_Heap_Graph.pdf — Trang 11",
              },
              {
                front: "Tại sao kích thước bảng băm m trong Quadratic Probing nên là số nguyên tố?",
                back: "Đảm bảo tìm được ô trống nếu bảng đầy dưới 50% (λ < 0.5) và phân bố chỉ số đều hơn.",
                citation: "Slide_Ch4_HashTable_Heap_Graph.pdf — Trang 12",
              },
              {
                front: "Khi xóa phần tử trong Linear Probing, tại sao không được đặt ô về EMPTY?",
                back: "Vì sẽ làm đứt chuỗi thăm dò khiến thao tác tìm kiếm các phần tử đụng độ phía sau dừng sớm sai lệch. Phải đánh dấu DELETED (Tombstone).",
                citation: "Slide_Ch4_HashTable_Heap_Graph.pdf — Trang 10",
              },
            ],
          },
        },
        onEvent
      );
      emitValidated(
        {
          type: "tool_result",
          tool: "propose_flashcards",
          ok: true,
          summary: "Đã tạo đề xuất HITL gồm 3 thẻ FSRS-6 mới",
        },
        onEvent
      );
    } else {
      const proposalId = `prop-sch-${Date.now()}`;
      emitValidated(
        {
          type: "tool_start",
          tool: "propose_schedule_plan",
          args: { strategy: "ExamDNA × MasteryGap × Urgency + PrerequisiteBacktracking" },
        },
        onEvent
      );
      await sleep(380);
      emitValidated(
        {
          type: "ui_action",
          action: "PROPOSE_SCHEDULE",
          payload: {
            proposalId,
            courseId,
            reason:
              "Phát hiện node AVL (36%) & RBT (41%) đang đỏ và chiếm 42% Exam DNA. Đã truy ngược cạnh tiên quyết BST để xếp thứ tự ôn không nhảy cóc.",
            sessions:
              courseId === "mt1003"
                ? [
                    {
                      title: "[Ôn gốc tiên quyết] Đổi biến & dấu đổi cận tích phân",
                      scheduledDate: "2026-12-06",
                      durationMinutes: 40,
                      conceptNodeIds: ["m_int"],
                      conceptLabels: ["Kỹ thuật Đổi biến & Từng phần"],
                      priorityScore: 0.82,
                    },
                    {
                      title: "[Trọng tâm 42% đề] Tích phân suy rộng loại 1 & 2 + Tiêu chuẩn so sánh",
                      scheduledDate: "2026-12-07",
                      durationMinutes: 60,
                      conceptNodeIds: ["m_improper"],
                      conceptLabels: ["Tích phân Suy rộng Loại 1 & 2"],
                      priorityScore: 0.96,
                    },
                  ]
                : [
                    {
                      title: "[Gốc tiên quyết] Củng cố phép xóa 2 con & chiều cao BST",
                      scheduledDate: "2026-12-08",
                      durationMinutes: 35,
                      conceptNodeIds: ["n_bst"],
                      conceptLabels: ["Cây Tìm kiếm Nhị phân (BST)"],
                      priorityScore: 0.78,
                    },
                    {
                      title: "[Trọng tâm 34% đề] Thực hành 4 phép xoay AVL (LL/RR/LR/RL)",
                      scheduledDate: "2026-12-09",
                      durationMinutes: 60,
                      conceptNodeIds: ["n_avl"],
                      conceptLabels: ["Cây AVL & 4 Phép Xoay"],
                      priorityScore: 0.95,
                    },
                    {
                      title: "[Trọng tâm 25% đề] 5 bất biến & Đổi màu cây Red-Black",
                      scheduledDate: "2026-12-10",
                      durationMinutes: 50,
                      conceptNodeIds: ["n_rbt"],
                      conceptLabels: ["Cây Đỏ-Đen (Red-Black)"],
                      priorityScore: 0.89,
                    },
                  ],
          },
        },
        onEvent
      );
      emitValidated(
        {
          type: "tool_result",
          tool: "propose_schedule_plan",
          ok: true,
          summary: "Đã tính lịch ôn theo Priority Formula (chờ xác nhận HITL)",
        },
        onEvent
      );
    }

    // Step 4: Stream text deltas smoothly
    const reply = isMermaidQuery
      ? "Mình đã đối chiếu **Slide Chương 3 (Trang 24)** và dựng sơ đồ trực quan ngay phía trên cho bạn theo đúng phong cách học *Visual Examples*. Điểm dễ nhầm nhất ở dạng **Left-Right (LR)** là bạn phải xoay **con trái trước** để duỗi thẳng nhánh, rồi mới xoay **gốc mất cân bằng** sang phải."
      : isFlashcardQuery
        ? "Mình đã trích xuất 3 lỗ hổng hay mất điểm nhất trong phần **Bảng Băm & Xử lý Đụng độ** (Load Factor, số nguyên tố trong Quadratic Probing và Tombstone khi xóa). Bạn xem trước bộ 3 thẻ **FSRS-6** ở thẻ xác nhận bên dưới và bấm **Xác nhận lưu** để thêm thẳng vào bộ ôn nhé!"
        : "Mình đã kiểm tra **Heatmap** + **Exam DNA** của môn học và đánh dấu trực tiếp các node trọng tâm trên **graphView**:\n\n1. **Lỗ hổng gốc:** Phần nền tảng tiên quyết cần củng cố nhanh trước khi đi sâu vào node đỏ.\n2. **Ưu tiên theo Exam DNA:** Các chủ đề vừa đánh dấu chiếm tỷ trọng điểm cao nhất trong các đề thi cũ.\n\nBạn bấm **Xác nhận lưu vào Lịch** ở thẻ đề xuất bên dưới để hệ thống đồng bộ ngay sang tab **Calendar & Tiến độ** (chống trùng lặp bằng `proposal_id`).";

    const chunks = reply.match(/.{1,18}/g) ?? [reply];
    for (const delta of chunks) {
      emitValidated({ type: "text_delta", delta }, onEvent);
      await sleep(24);
    }

    emitValidated(
      {
        type: "done",
        sessionId: `sess-${courseId}`,
        usage: { inputTokens: 1640, outputTokens: 285, estimatedUsd: 0.00041 },
      },
      onEvent
    );
  },

  async confirmProposal(proposalId) {
    await sleep(200);
    if (committedProposalIds.has(proposalId)) {
      return { ok: true, alreadyCommitted: true };
    }
    committedProposalIds.add(proposalId);
    return { ok: true, alreadyCommitted: false };
  },

  async rejectProposal() {
    await sleep(150);
    return { ok: true };
  },

  async runSocraticSnap(_courseId, payload): Promise<SocraticSnapResult> {
    await sleep(850);
    const isCode = Boolean(payload.codeText?.trim());

    if (isCode) {
      return {
        id: `snap-${Date.now()}`,
        recognizedSteps: [
          "Dòng 1–3: Khai báo hàm rightRotate(Node* y) và lấy con trái x = y->left.",
          "Dòng 4: Gán x->right = y (ngắt mất cây con phải cũ T2 của x!).",
          "Dòng 5–6: Cập nhật lại chiều cao height(y) và height(x).",
        ],
        verificationPassed: false,
        pythonCheckSummary:
          "Python Sandbox (code_execution) chạy test case chèn [30, 10, 20]: Phát hiện mất subtree T2 → Inorder traversal sai kỳ vọng [10, 20, 30] (thực tế chỉ còn [10, 30]).",
        firstErrorStepIndex: 1,
        errorCategory: "POINTER_OVERWRITE_LOSS",
        hintLevel1Socratic:
          "Trước khi bạn nối `x->right = y` ở bước 2, nếu node `x` vốn đang có sẵn một cây con phải `T2` thì con trỏ tới `T2` sẽ đi đâu nhỉ?",
        hintLevel2Detailed:
          "Bạn cần lưu tạm `Node* T2 = x->right;` trước khi gán `x->right = y`, sau đó nối lại `y->left = T2;` vì mọi khóa trong `T2` đều lớn hơn `x` và nhỏ hơn `y`.",
        fullSolutionHidden:
          "Node* rightRotate(Node* y) {\n  Node* x = y->left;\n  Node* T2 = x->right;\n  x->right = y;\n  y->left = T2;\n  y->height = 1 + max(h(y->left), h(y->right));\n  x->height = 1 + max(h(x->left), h(x->right));\n  return x;\n}",
        relatedConceptKeys: ["avl_tree", "binary_search_tree"],
        masteryDelta: 0.06,
      };
    }

    return {
      id: `snap-${Date.now()}`,
      recognizedSteps: [
        "Bước 1: Đề bài tính tích phân I = ∫_0^1 x * e^(-x^2) dx bằng phép đổi biến u = -x^2.",
        "Bước 2: Lấy vi phân du = 2x dx (sai dấu trừ!) → x dx = (1/2) du.",
        "Bước 3: Đổi cận x=0 → u=0, x=1 → u=-1 và suy ra I = (1/2)(e^-1 - 1) < 0.",
      ],
      verificationPassed: false,
      pythonCheckSummary:
        "Python SymPy Sandbox (code_execution): Giá trị đúng I = (1 - e^-1)/2 ≈ 0.31606 > 0. Bài làm sinh viên ra -0.31606 (lệch dấu ở Bước 2).",
      firstErrorStepIndex: 1,
      errorCategory: "SIGN_ERROR",
      hintLevel1Socratic:
        "Hàm dưới dấu tích phân x·e^(-x²) luôn dương trên [0, 1] nhưng kết quả bước 3 lại ra số âm. Bạn kiểm tra lại đạo hàm của u = -x² ở Bước 2 xem dấu của du đã đúng chưa nhé?",
      hintLevel2Detailed:
        "Khi đặt u = -x², ta có du = -2x dx ⇒ x dx = -1/2 du. Thêm dấu trừ sẽ đảo lại thành I = -1/2 · (e^-1 - 1) = (1 - e^-1) / 2.",
      fullSolutionHidden:
        "Đặt u = -x² ⇒ du = -2x dx ⇒ x dx = -du/2.\nĐổi cận: x=0 ⇒ u=0; x=1 ⇒ u=-1.\nI = ∫_0^{-1} (-1/2) e^u du = (1/2) ∫_{-1}^0 e^u du = (1 - e^{-1}) / 2 ≈ 0.3161.",
      relatedConceptKeys: ["integration_techniques", "improper_integrals"],
      masteryDelta: 0.08,
    };
  },

  async getScheduleLessons(_scheduleId, courseId = "co2003") {
    await sleep(160);
    return TASK_LESSONS[courseId] ?? TASK_LESSONS.co2003;
  },

  async submitLessonQuiz(lessonId, answers) {
    await sleep(140);
    const totalCount = Math.max(1, Object.keys(answers).length);
    return {
      lessonId,
      score: 100,
      correctCount: totalCount,
      totalCount,
    };
  },

  async getMockExams(courseId, period) {
    const base = INITIAL_MOCK_EXAMS[courseId] ?? INITIAL_MOCK_EXAMS.co2003;
    const exam: MockExam = {
      ...base,
      period: period ?? "midterm",
      difficulty: "sample_match",
      questionCount: base.questions.length,
      basedOnSample: true,
    };
    return [exam];
  },

  async generateMockExam(courseId, payload) {
    await sleep(450);
    const base = INITIAL_MOCK_EXAMS[courseId] ?? INITIAL_MOCK_EXAMS.co2003;
    const periodLabel = payload.period === "midterm" ? "Giữa kỳ" : "Cuối kỳ";
    return {
      id: `exam-ai-${Date.now()}`,
      courseId,
      title: `Đề ${periodLabel} (AI) — ${payload.questionCount} câu`,
      focusMode: payload.difficulty === "weak_focus" ? "weak_nodes" : "exam_dna",
      period: payload.period,
      difficulty: payload.difficulty,
      questionCount: payload.questionCount,
      basedOnSample: payload.followSampleExam,
      sampleSource: "Đề mẫu của môn học",
      durationMinutes: Math.max(10, Math.round(payload.questionCount * 1.5)),
      questions: base.questions,
      status: "READY",
      score: null,
      createdAt: new Date().toISOString(),
    };
  },

  async submitMockExam(examId, payload) {
    await sleep(180);
    const allExams = Object.values(INITIAL_MOCK_EXAMS);
    const matched = allExams.find((e) => e.id === examId) ?? INITIAL_MOCK_EXAMS.co2003;
    const totalCount = matched.questions.length;
    const correctCount = matched.questions.filter((q) => payload.answers[q.id] === q.correctIndex).length;
    return {
      examId,
      score: Math.round((correctCount / Math.max(1, totalCount)) * 100),
      correctCount,
      totalCount,
    };
  },

  async getFlashcards(courseId) {
    if (!courseId) return Object.values(INITIAL_FLASHCARDS).flat();
    return INITIAL_FLASHCARDS[courseId] ?? [];
  },

  async generateFlashcards(courseId) {
    await sleep(300);
    return INITIAL_FLASHCARDS[courseId] ?? [];
  },

  async reviewFlashcard(_cardId, rating) {
    await sleep(160);
    // Deterministic FSRS-6 DSR preview approximation for prototype
    const multiplierMap: Record<1 | 2 | 3 | 4, number> = {
      1: 0.25, // Again -> relearn same day
      2: 1.2, // Hard
      3: 2.6, // Good
      4: 4.5, // Easy
    };
    const nextIntervalDays = Math.max(1, Math.round(1.5 * multiplierMap[rating]));
    const stability = Number((1.4 * multiplierMap[rating]).toFixed(2));
    const difficulty = Number(Math.min(10, Math.max(1, 6.4 + (3 - rating) * 0.6)).toFixed(2));
    return { nextIntervalDays, stability, difficulty };
  },

  async getGamificationSummary() {
    return {
      streakDays: 12,
      dailyFocusMinutes: 75,
      dailyRecallCompleted: 2,
      dailyRecallGoal: 5,
      badges: STUDY_BADGES,
    };
  },

  async logFocusMinutes(minutes) {
    await sleep(120);
    return { focusMinutes: 75 + minutes, streakDays: 12 };
  },

  async getMockExam(courseId) {
    return INITIAL_MOCK_EXAMS[courseId] ?? INITIAL_MOCK_EXAMS.co2003;
  },

  async getSchedules(courseId) {
    if (!courseId) return INITIAL_SCHEDULES;
    return INITIAL_SCHEDULES.filter((s) => s.courseId === courseId);
  },

  async autoPlanSchedule(courseId) {
    await sleep(250);
    return INITIAL_SCHEDULES.filter((s) => s.courseId === courseId);
  },

  async updateScheduleStatus(scheduleId, status) {
    await sleep(120);
    const found = INITIAL_SCHEDULES.find((s) => s.id === scheduleId) ?? INITIAL_SCHEDULES[0];
    return { ...found, id: scheduleId, status };
  },

  async repairMermaid(_brokenCode, _parserError) {
    await sleep(400);
    return {
      repairedCode: `flowchart LR
    A["Input chưa chuẩn cú pháp"] --> B["Self-Healing Guard (flash-lite)"]
    B --> C["Sơ đồ Mermaid hợp lệ đã tự sửa"]`,
    };
  },
};
