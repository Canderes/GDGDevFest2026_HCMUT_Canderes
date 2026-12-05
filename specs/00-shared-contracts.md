# 00. Shared Contracts (v2.1 — Core Flow Focus, Batch Upload Locked, Onboarding & Journals)

> **Owner:** M0 (Coordinator). Phiên bản **v2.1** đã hợp nhất:
> 1. Quyết định chốt **PR #2 (M1)** (Batch Upload `files` + partial rejection + ngưỡng `15 * 1024 * 1024` bytes / `80` trang + `pymupdf`).
> 2. Đồng bộ **PR #1 (M3)** (`HealthResponse` phẳng + `budget` chi tiết, `camelCase` toàn phần).
> 3. Điều chỉnh trọng tâm sản phẩm từ Lead: **tập trung luồng chính (Tabs 1–5 + Onboarding & Learning/Exam Journal + Lịch độc lập hỗ trợ đồng bộ Google Calendar)**, loại bỏ style tags cứng ở hồ sơ người dùng, tạm hoãn đầu tư sâu 2 tính năng ngoài lề (Tab 6 Active Recall/Badges & Tab 7 QnA Socratic Snap → `P2 / OPTIONAL`), và **kiểm tra toàn vẹn trên Localhost trước khi Deploy**.

---

## 0. Phân mức Ưu tiên Triển khai (Core Flow First)

| Ưu tiên | Phạm vi tính năng | Ghi chú triển khai |
| :--- | :--- | :--- |
| **P0 — CORE FLOW (Bắt buộc hoàn thiện & test toàn vẹn)** | 1. **Đăng ký ban đầu & Onboarding Context** + **Learning/Exam Journal**<br>2. **Lịch & Sự kiện chủ động** (DB cục bộ độc lập trước, có hook đồng bộ Google Calendar)<br>3. **Database Tài liệu** (Upload lẻ/Batch folder auto-classify, SHA-256 dedup, Hybrid RRF, GraphView + Exam DNA)<br>4. **Kế hoạch học tập từng môn & Workspace Học tập** (Bài giảng AI 3-in-1 + Quiz 4 câu đóng sách + Pomodoro)<br>5. **Set Đề Thi AI (GK/CK + Navigator) + Exam Progress Journal**<br>6. **Agent Orb** (Bounded ReAct + Dual-Channel Typed SSE + HITL) | Tập trung 100% công sức M0, M1, M2, M3 để luồng chính chạy mượt, ổn định trên Localhost trước khi deploy. |
| **P2 — DEFERRED (Tạm hoãn đầu tư sâu)** | - **Tab 6:** Ôn tập Chủ động / FSRS Flashcards & Huy hiệu<br>- **Tab 7:** QnA Đa phương thức / Socratic Snap chụp ảnh | Giữ bảng DB & UI prototype sẵn có; **KHÔNG** ưu tiên tốn thời gian/credits phát triển backend sâu cho đến khi P0 đạt 100% toàn vẹn. |

---

## 1. Kiến trúc Localhost-First & Quy trình Deploy Cơ bản (Sau khi Kiểm chứng Toàn vẹn)

> **Nguyên tắc triển khai:** Triển khai và kiểm thử **toàn vẹn end-to-end trên Localhost** (Docker Postgres `pgvector` + FastAPI `:8000` + Next.js `:3000` với `NEXT_PUBLIC_USE_MOCK=false`) **trước**, sau đó mới đẩy lên **Cloudflare Pages + Google Cloud Run**.

| Service | Tech Stack | Local URL (Ưu tiên test toàn vẹn) | Basic Deploy (Sau khi Localhost PASS) |
| :--- | :--- | :--- | :--- |
| **Frontend** | Next.js 15 (`output: "export"`, TypeScript, Tailwind, React Flow, Zod) | `http://localhost:3000` | **Cloudflare Pages** (`https://<project>.pages.dev`) |
| **Backend API** | FastAPI (Python 3.11+, Pydantic v2, SQLAlchemy 2.0 async) | `http://localhost:8000` | **Google Cloud Run** (từ Google Cloud Shell, `--timeout=300`) |
| **OpenAPI Docs** | FastAPI Swagger | `http://localhost:8000/docs` | `https://<cloud-run-url>/docs` |
| **Database** | PostgreSQL 16 + `pgvector` + `unaccent` | `localhost:5432` (Docker) | **Neon** hoặc **Supabase** Free Tier (`pgvector` + `unaccent`) |
| **File Storage** | Local Volume (`./storage/uploads`) + `StorageAdapterProtocol` | Localhost FS | **Cloudflare R2** (10GB Free) hoặc **GCS** (5GB Free) |

### Quy ước Wire Format, CORS & SSE
- **JSON Wire Format (BẮT BUỘC):** Mọi JSON Request/Response REST & SSE đi qua HTTP đều dùng **`camelCase`** (`CamelModel` tại `backend/core/schemas.py`).
- **CORS Động:** Đọc từ `ALLOWED_ORIGINS` (kèm regex `https://.*\.pages\.dev`).
- **SSE Streaming:** Luôn gắn `Cache-Control: no-cache`, `Connection: keep-alive`, `X-Accel-Buffering: no`.

---

## 2. Database Schema Chuẩn — 19 Nhóm Bảng (PostgreSQL 16 + `pgvector`)

### Nhóm A — Auth, Onboarding Context, Courses, Calendar & Learning/Exam Journals (M0 sở hữu)
1. **`users`**: `id (UUID PK)`, `email (TEXT UNIQUE)`, `password_hash (TEXT)`, `display_name (TEXT)`, `created_at`
2. **`user_profiles`** *(Không bắt buộc dùng style tags cứng; tập trung Onboarding Context & Journal)*:
   - `user_id (UUID PK FK -> users.id)`, `major (TEXT)`, `academic_year (INT)`, `target_gpa (NUMERIC(3,2))`
   - `onboarding_completed (BOOLEAN DEFAULT FALSE)`
   - `background_summary (TEXT DEFAULT '')` *(mô tả hoàn cảnh, mục tiêu học tập từ màn đăng ký ban đầu)*
   - `google_calendar_connected (BOOLEAN DEFAULT FALSE)`
   - `learning_style (TEXT NULL DEFAULT NULL)` *(Deprecated/Optional — giữ để tương thích ngược, không bắt buộc dùng tag phong cách trên UI)*
   - `semantic_context_json (JSONB DEFAULT '{}')`, `updated_at`
3. **`courses`**:
   - `id (UUID PK)`, `user_id (UUID FK)`, `code (TEXT)`, `title (TEXT)`, `semester (TEXT DEFAULT 'HK261')`, `exam_date (DATE NULL)`, `created_at`
4. **`calendar_events`** *(Lịch độc lập trong DB riêng trước, sẵn sàng đồng bộ Google Calendar 2 chiều)*:
   - `id (UUID PK)`, `user_id (UUID FK)`, `course_id (UUID FK NULL)`
   - `event_date (DATE)`, `event_time (TEXT)`, `end_time (TEXT NULL)`, `title (TEXT)`, `description (TEXT DEFAULT '')`
   - `event_type (TEXT CHECK IN ('exam','deadline','lab','study','personal'))`
   - `source (TEXT CHECK IN ('local','google_calendar') DEFAULT 'local')`
   - `external_event_id (TEXT NULL)` *(Google Calendar Event ID nếu có đồng bộ)*
   - `sync_status (TEXT CHECK IN ('local_only','synced','pending_sync','sync_error') DEFAULT 'local_only')`
   - `last_synced_at (TIMESTAMPTZ NULL)`, `created_at`
5. **`learning_journals`** *(MỚI — Nhật ký tiến độ giải đề Exam Journal + Nhật ký học tập & Onboarding hiểu người dùng)*:
   - `id (UUID PK)`, `user_id (UUID FK)`, `course_id (UUID FK NULL)`, `mock_exam_id (UUID FK NULL)`
   - `entry_type (TEXT CHECK IN ('exam_reflection','study_reflection','onboarding_baseline','milestone'))`
   - `title (TEXT)`, `content_md (TEXT)`
   - `score_snapshot (FLOAT NULL)` *(điểm bài giải đề tại thời điểm ghi journal)*
   - `confidence_level (INT NULL CHECK 1..5)`
   - `mistake_tags_json (JSONB DEFAULT '[]')` *(danh sách dạng sai tự chọn/tự ghi nếu cần)*
   - `ai_insight (TEXT NULL)` *(tùy chọn nhận xét tiến bộ)*
   - `created_at`, `updated_at`

### Nhóm B — Database Học liệu, Hybrid RAG, GraphView & Exam DNA (M1 sở hữu ghi)
6. **`documents`**:
   - `id (UUID PK)`, `course_id (UUID FK)`, `user_id (UUID FK)`
   - `doc_type (TEXT CHECK IN ('slides', 'curr', 'exam'))`
   - `filename (TEXT)`, `storage_uri (TEXT)`, `sha256_hash (TEXT)` *(Unique per `course_id`)*
   - `page_count (INT)`, `status (TEXT CHECK IN ('UPLOADED','PARSING_PAGES','EMBEDDING_CHUNKS','EXTRACTING_GRAPH','READY','FAILED'))`
   - `failed_step (TEXT NULL)`, `error_message (TEXT NULL)`, `created_at`
7. **`document_chunks`**:
   - `id (UUID PK)`, `document_id (UUID FK)`, `course_id (UUID FK)`, `page_number (INT)`, `section_title (TEXT)`
   - `contextual_prefix (TEXT)`, `content (TEXT)`
   - `content_tsv (TSVECTOR GENERATED ALWAYS)` *(GIN index, `simple` + `immutable_unaccent`)*
   - `embedding (vector(768))` *(HNSW index `vector_cosine_ops`, `gemini-embedding-001`)*
8. **`concept_nodes`**:
   - `id (UUID PK)`, `course_id (UUID FK)`, `concept_key (TEXT)` *(Unique per course)*
   - `label (TEXT)`, `summary (TEXT)`, `chapter (TEXT)`
   - `exam_weight (FLOAT DEFAULT 0.0)`, `is_exam_hotspot (BOOLEAN DEFAULT FALSE)`
   - `source_citations_json (JSONB)`, `pos_x (FLOAT DEFAULT 0)`, `pos_y (FLOAT DEFAULT 0)`
9. **`concept_edges`**:
   - `id (UUID PK)`, `course_id (UUID FK)`, `source_node_id (UUID FK)`, `target_node_id (UUID FK)`
   - `edge_type (TEXT CHECK IN ('PREREQUISITE', 'PART_OF', 'RELATED'))`, `weight (FLOAT DEFAULT 1.0)`
10. **`exam_dna_reports`**:
    - `id (UUID PK)`, `course_id (UUID FK UNIQUE)`, `analyzed_exams_count (INT)`, `summary_json (JSONB)`, `updated_at`

### Nhóm C — Workspace Lessons, Exam Studio, Mastery, Plans, Agent Chat & P2 Deferred (M2 sở hữu ghi)
11. **`user_concept_mastery`**: `(user_id, concept_node_id) PK`, `mastery_score`, `attempts_count`, `last_practiced_at`
12. **`concept_lessons`** *(Cache bài giảng 3-in-1 + 4 câu Quiz đóng sách)*: `id`, `course_id`, `concept_node_id UNIQUE`, `title`, `lesson_json`, `quiz_json`, `citation`, `updated_at`
13. **`mock_exams`** *(Set Đề Thi GK/CK + Navigator)*: `id`, `course_id`, `user_id`, `period`, `difficulty`, `based_on_sample`, `sample_source`, `title`, `question_count`, `duration_minutes`, `questions_json`, `answers_json`, `flagged_ids`, `score`, `status`, `created_at`
14. **`study_schedules`** *(Kế hoạch từng môn)*: `id`, `user_id`, `course_id`, `concept_node_ids`, `title`, `scheduled_date`, `duration_minutes`, `priority_score`, `status`, `proposal_id UNIQUE`
15. **`chat_sessions` & `chat_messages`**: `chat_sessions (id, user_id, course_id, channel, title, created_at)` & `chat_messages (id, session_id, role, content_md, ui_actions_json, citations_json, created_at)`
16. **`agent_proposals`**: `proposal_id (PK)`, `user_id`, `course_id`, `action_type`, `payload_json`, `status`, `created_at`
17. **`token_usage_logs`** *(M0 FinOps \$5 Guard)*: `id`, `user_id`, `module`, `model_id`, `input_tokens`, `output_tokens`, `thoughts_tokens`, `cached_tokens`, `estimated_usd`, `created_at`
18. **`flashcards`** *(P2 Deferred)*: giữ schema FSRS-6 sẵn cho giai đoạn mở rộng sau.
19. **`user_daily_activity`** *(P2 Deferred / Streak)*: giữ schema sẵn cho Streak & Pomodoro minutes.

---

## 3. Internal Service Interfaces (M0 & M1 → M2)

### M0 — `VertexGateway` (`backend/core/vertex_gateway.py`)
- `generate_text(prompt, *, task_tier: Literal["lite","standard","reasoning"], system_instruction, response_schema=None, tools=None, max_output_tokens=1024, user_id, module)`
- `generate_multimodal(parts, *, task_tier="standard", enable_code_execution=False, response_schema=None, user_id, module)`
- `embed_texts(texts: list[str], *, task_type="RETRIEVAL_DOCUMENT", output_dim=768, user_id, module) -> list[list[float]]`
- `get_budget_status() -> BudgetStatusSchema`

- **Nhật ký Tự động (`backend/core/journal_service.py` — \$0 AI):**
  - `record_onboarding_journal(...)` *(M0 tự gọi khi đăng ký/onboarding)*
  - `record_exam_completion_journal(...)` *(M2 tự gọi khi nộp đề thi — tự tính `scoreDelta` & gom `weak_topics`)*
  - `record_study_milestone_journal(...)` *(M2 tự gọi khi xong quiz Workspace hoặc xong task kế hoạch)*
  - `get_user_journal_context_summary(session, user_id, course_id)` *(M2 dùng để nạp ngữ cảnh người dùng thay cho style tags)*

### M1 — `KnowledgeService` (`backend/modules/knowledge/service.py` theo `KnowledgeServiceProtocol`)
- `hybrid_search(course_id: UUID, query: str, top_k: int = 6) -> list[SearchChunkDTO]`
- `get_course_graph(course_id: UUID, user_id: UUID | None = None) -> GraphDTO`
- `get_prerequisite_chain(course_id: UUID, concept_node_id: UUID, max_depth: int = 4) -> list[ConceptNodeDTO]`
- `get_exam_dna(course_id: UUID) -> ExamDnaDTO | None`

---

## 4. Hợp đồng REST API (`/api/v1/*`)

> Chuẩn lỗi chung: `{"error": {"code": "VALIDATION_ERROR|BUDGET_EXCEEDED|NOT_FOUND|UNAUTHORIZED|UPSTREAM_AI_ERROR|STORAGE_ERROR", "message": "...", "details": {...}}}`

### Nhóm M0 (Auth, Registration & Onboarding, Health, Profile, Courses, Calendar & Journals)
- `POST /api/v1/auth/register` *(body: `{email, password, displayName, major?, academicYear?, targetGpa?, backgroundSummary?, initialJournalNote?}`)* → Tạo user + profile + tự ghi journal `onboarding_baseline` nếu có; trả `{accessToken, tokenType, onboardingCompleted, user}`.
- `POST /api/v1/auth/login` *(body: `{email, password?}`)* → Trả `{accessToken, tokenType, onboardingCompleted, user}`.
- `GET  /api/v1/health` → Trả `camelCase` chuẩn đồng bộ M0 & M3:
  `{status, database, pgvector, mockAi, loadedModules, budgetUsedUsd, budgetCapUsd, budgetTier: "NORMAL"|"DEGRADED_LITE"|"HARD_LOCK", budget: {totalBudgetUsd, spentUsd, remainingUsd, softCapUsd, hardCapUsd, mode}}`.
- `GET  /api/v1/profile` / `PUT /api/v1/profile` → Đọc/cập nhật hồ sơ (`displayName`, `major`, `academicYear`, `targetGpa`, `onboardingCompleted`, `backgroundSummary`, `googleCalendarConnected`, `semanticContext`).
- `POST /api/v1/profile/onboarding` *(body: `{major, academicYear, targetGpa?, backgroundSummary, initialJournalNote?}`)* → Hoàn tất onboarding ban đầu (`onboardingCompleted=true`) + tùy chọn tạo mục `learning_journals` đầu tiên.
- `GET  /api/v1/courses` / `POST /api/v1/courses` → Liệt kê / tạo môn học (`semester`, `examDate`).
- `GET  /api/v1/calendar/events` / `POST /api/v1/calendar/events` / `PATCH /api/v1/calendar/events/{event_id}` / `DELETE /api/v1/calendar/events/{event_id}` → **CRUD lịch & sự kiện độc lập trên DB cục bộ**.
- `POST /api/v1/calendar/google/sync` *(body: `{accessToken?, calendarId?}`)* → Hook đồng bộ 2 chiều Google Calendar (nếu chưa cấu hình Google OAuth thì trả trạng thái `standalone_local` an toàn, không báo lỗi sập app).
- `GET  /api/v1/journals` *(query: `courseId?`, `entryType?`, `mockExamId?`)* → Danh sách nhật ký học tập & giải đề (**tự động ghi nhận** bởi hệ thống, sinh viên không cần viết thủ công).
- `POST /api/v1/journals/auto-exam` *(hook tự động tạo Exam Journal kèm `scoreDelta`)* & `GET /api/v1/journals/exam-progress` *(query: `courseId?`)* → Tổng hợp tiến độ giải đề (`latestScore`, `previousScore`, `scoreDelta`, `averageConfidence`, `timeline`).
- `POST /api/v1/journals` / `PATCH /api/v1/journals/{journal_id}` / `DELETE /api/v1/journals/{journal_id}` → API quản trị/mở rộng (không bắt buộc ghi thủ công trên UI).

### Nhóm M1 (Database, Upload Lẻ & Batch Khóa Cứng, Hybrid Search, Graph & Exam DNA)
- **Giới hạn thống nhất FE & BE (Chốt từ PR #2):**
  - `MAX_BATCH_UPLOAD_FILES = 10`, `MAX_UPLOAD_FILE_BYTES = 15 * 1024 * 1024` (15 MiB), `MAX_PDF_PAGES = 80` (đếm cấu trúc PDF bằng `pymupdf`, không OCR; đúng bằng ngưỡng là hợp lệ).
- `POST /api/v1/courses/{course_id}/documents` *(multipart: `file`, `doc_type=auto|slides|curr|exam`)* → Trả `202 Accepted` kèm `DocumentItem` (`detectedDocType`, `deduplicated`).
- `POST /api/v1/courses/{course_id}/documents/batch` *(multipart: **`files`** lặp lại cho từng file — chuẩn FastAPI `File(...)`, và `doc_type=auto|slides|curr|exam`)*:
  - **Batch rỗng (`0` file) hoặc `> 10` file:** Trả **`400 Bad Request`** với `{"error": {"code": "VALIDATION_ERROR", "message": "...", "details": {"maxFiles": 10, "received": N}}}`.
  - **Batch `1..10` file và có >= 1 file hợp lệ hoặc trùng SHA-256:** Trả **`202 Accepted`**:
    ```json
    {
      "items": [ { "id": "...", "courseId": "...", "docType": "slides", "detectedDocType": "slides", "filename": "...", "sha256Hash": "...", "pageCount": 24, "status": "UPLOADED", "deduplicated": false } ],
      "rejected": [
        { "index": 1, "filename": "too-big.pdf", "code": "FILE_TOO_LARGE", "reason": "Vượt giới hạn 15MB/tệp" }
      ]
    }
    ```
    *(Mã `code` chuẩn cho `rejected[]`: `FILE_TOO_LARGE | TOO_MANY_PAGES | INVALID_PDF | BUDGET_EXCEEDED | UPSTREAM_AI_ERROR | STORAGE_ERROR`.)*
  - **Batch `1..10` file nhưng TẤT CẢ đều bị từ chối (`items` rỗng):** Trả envelope lỗi chuẩn kèm toàn bộ danh sách file bị từ chối trong `error.details.rejected`, chọn HTTP status & `error.code` theo **thứ tự ưu tiên cố định (KHÔNG phụ thuộc thứ tự file trong batch)**:
    1. Có ít nhất 1 `STORAGE_ERROR` → **`503 Service Unavailable`** (`error.code = "STORAGE_ERROR"`)
    2. Không có `STORAGE_ERROR`, có ít nhất 1 `UPSTREAM_AI_ERROR` → **`503 Service Unavailable`** (`error.code = "UPSTREAM_AI_ERROR"`)
    3. Không có 2 loại trên, có ít nhất 1 `BUDGET_EXCEEDED` → **`429 Too Many Requests`** (`error.code = "BUDGET_EXCEEDED"`)
    4. Chỉ gồm lỗi đầu vào (`FILE_TOO_LARGE`, `TOO_MANY_PAGES`, `INVALID_PDF`) → **`422 Unprocessable Entity`** (`error.code = "VALIDATION_ERROR"`)
    *(Nếu có >= 1 file hợp lệ hoặc trùng SHA-256, LUÔN trả **`202 Accepted`** kể cả các file còn lại có lỗi hạ tầng).*
  - **Quy ước `rejected[].index` giữa M1 & M3 (Chốt từ PR #3):**
    - **Backend (M1):** `rejected[].index` luôn là chỉ số **0-based theo đúng thứ tự danh sách `files` trong multipart request mà backend nhận được** (backend không đoán thứ tự UI).
    - **Frontend (M3):** Khi lọc cục bộ file `> 15 MiB`, M3 giữ bảng ánh xạ `validOriginalIndices` từ vị trí trong request về vị trí gốc người dùng chọn, rồi ánh xạ ngược `index` của **cả `202.rejected` lẫn `error.details.rejected` (`422`/`429`/`503`)** về chỉ số gốc (không đối chiếu theo tên file để tránh nhầm file trùng tên). Nếu toàn bộ file bị loại cục bộ ở client thì không gửi request rỗng lên server.
- `GET  /api/v1/courses/{course_id}/documents` / `POST .../documents/{doc_id}/retry`.
- `POST /api/v1/courses/{course_id}/search` *(body: `{query, topK}`)* → Hybrid RRF Search.
- `GET  /api/v1/courses/{course_id}/graph` → `nodes` (kèm `examWeight`, `isExamHotspot`, `masteryScore`, `heatmapColor`) & `edges`.
- `GET  /api/v1/courses/{course_id}/exam-dna` → Báo cáo Exam DNA.

### Nhóm M2 (Core Flow: Workspace Lessons, Exam Studio + Journal Hook, Agent SSE & Planner)
- `POST /api/v1/schedules/{schedule_id}/lessons` → Trả danh sách `LessonConceptUnit[]` (3-in-1 + 4 câu quiz đóng sách; cache trong `concept_lessons`).
- `POST /api/v1/lessons/{lesson_id}/quiz/submit` *(body: `{answers}`)* → Chấm 4 câu đóng sách (\$0 AI) + cập nhật `user_concept_mastery`.
- `GET  /api/v1/courses/{course_id}/mock-exams` *(query: `period?=midterm|final`)* → Danh sách Set Đề Thi.
- `POST /api/v1/courses/{course_id}/mock-exams/generate` *(body: `{period, difficulty, questionCount, followSampleExam}`)* → Sinh đề thi AI theo batch `<= 15` câu/lượt.
- `POST /api/v1/mock-exams/{exam_id}/submit` *(body: `{answers, flaggedIds?, reflectionNote?, confidenceLevel?, mistakeTags?}`)* → Chấm điểm (\$0 AI) + cập nhật Heatmap + tự động ghi 1 bản ghi `exam_reflection` vào `learning_journals` (kèm `scoreDelta` so với lần giải đề trước của môn).
- `POST /api/v1/courses/{course_id}/chat/stream` *(body: `{sessionId?, channel, message, activeNodeIds?}`)* → Dual-Channel Typed SSE (đọc thêm `backgroundSummary` & các mục `learning_journals` gần nhất để hiểu người dùng!).
- `POST /api/v1/proposals/{proposal_id}/confirm` / `reject` → HITL 1-click idempotent.
- `GET  /api/v1/calendar/schedules` / `POST /api/v1/courses/{course_id}/calendar/auto-plan` / `PATCH /api/v1/calendar/schedules/{id}`.
- `POST /api/v1/mermaid/repair` *(body: `{brokenCode, parserError}`)* → Tự sửa 1 lượt bằng `flash-lite`.
- *(P2 Deferred — không ưu tiên trong đợt lõi)*: `GET /api/v1/flashcards/due`, `POST /api/v1/flashcards/{id}/review`, `POST /api/v1/courses/{id}/socratic-snap`, `GET /api/v1/gamification/summary`.

---

## 5. Hợp đồng Dual-Channel Typed SSE (`POST /chat/stream`)

```typescript
export type AgentStreamEvent =
  | { type: "status"; message: string }
  | { type: "tool_start"; tool: string; args: Record<string, unknown> }
  | { type: "tool_result"; tool: string; ok: boolean; summary: string }
  | {
      type: "ui_action";
      action:
        | "HIGHLIGHT_GRAPH_NODES"
        | "OPEN_FLASHCARD_DECK"
        | "OPEN_MOCK_EXAM"
        | "PROPOSE_SCHEDULE"
        | "PROPOSE_FLASHCARDS"
        | "RENDER_MERMAID";
      payload: Record<string, unknown>;
    }
  | { type: "citation"; items: Array<{ file: string; page: number; snippet: string }> }
  | { type: "text_delta"; delta: string }
  | { type: "error"; code: string; message: string; recoverable: boolean }
  | {
      type: "done";
      sessionId: string;
      usage: { inputTokens: number; outputTokens: number; estimatedUsd: number };
    };
```
