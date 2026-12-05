# 00. Shared Contracts (v2 — Finalized after UI Lock)

> **Owner:** M0 (Coordinator). Phiên bản **v2** đã đồng bộ 100% với giao diện **Second Brain OS (8 Tabs)** đã chốt của toàn team. Mọi module M0–M3 bắt buộc triển khai khớp tuyệt đối tài liệu này.

---

## 1. Kiến trúc Localhost, Deploy Cơ bản (Cloudflare + Cloud Run) & Quy ước JSON

| Service | Tech Stack | Local URL | Basic Deploy (Free Tier / \$0 Fixed Cost) |
| :--- | :--- | :--- | :--- |
| **Frontend** | Next.js 15 (Static Export `output: "export"`, TypeScript, Tailwind, React Flow, Zod) | `http://localhost:3000` | **Cloudflare Pages** (`https://<project>.pages.dev`) |
| **Backend API** | FastAPI (Python 3.11+, Pydantic v2, SQLAlchemy 2.0 async) | `http://localhost:8000` | **Google Cloud Run** (deploy từ Google Cloud Shell, `--timeout=300`) |
| **OpenAPI Docs** | FastAPI Swagger | `http://localhost:8000/docs` | `https://<cloud-run-url>/docs` |
| **Database** | PostgreSQL 16 + `pgvector` + `unaccent` | `localhost:5432` (Docker) | **Neon** hoặc **Supabase** Free Tier (`pgvector` + `unaccent`) |
| **File Storage** | Local Volume (`./storage/uploads`) + `StorageAdapterProtocol` | Localhost FS | **Cloudflare R2** (10GB Free) hoặc **GCS** (5GB Free) |

### Lưu ý Bắt buộc cho Deploy Cơ bản (CORS & SSE)
- **CORS Động:** Backend đọc danh sách domain từ `ALLOWED_ORIGINS` (phân cách dấu phẩy, VD: `http://localhost:3000,https://canderes.pages.dev`).
- **SSE Streaming qua Cloudflare/Cloud Run:** Endpoint `/chat/stream` luôn gắn header `Cache-Control: no-cache`, `Connection: keep-alive`, `X-Accel-Buffering: no`.

### Quy ước JSON Wire Format (BẮT BUỘC — Tránh lệch FE/BE)
- **Mọi JSON Request/Response REST & SSE đi qua HTTP đều dùng `camelCase`** (khớp 100% `frontend/src/contracts/api.ts` và `sse.ts`).
- M0 cung cấp base class `CamelModel(BaseModel)` (`alias_generator=to_camel, populate_by_name=True`) tại `backend/core/schemas.py` để code Python & SQL dùng `snake_case` tự nhiên nhưng tự động serialize/deserialize `camelCase`.

---

## 2. Database Schema Chuẩn — 18 Bảng (PostgreSQL 16 + `pgvector`)

### Nhóm A — Auth, Người dùng, Môn học & Sự kiện Trường (M0 sở hữu khởi tạo)
1. **`users`**: `id (UUID PK)`, `email (TEXT UNIQUE)`, `password_hash (TEXT)`, `display_name (TEXT)`, `created_at`
2. **`user_profiles`**:
   - `user_id (UUID PK FK -> users.id)`, `major (TEXT)`, `academic_year (INT)`, `learning_style (TEXT)` (`visual_examples|formal_theory|practice_first`), `target_gpa (NUMERIC(3,2))`, `semantic_context_json (JSONB)`, `updated_at`
3. **`courses`**:
   - `id (UUID PK)`, `user_id (UUID FK)`, `code (TEXT)`, `title (TEXT)`, `semester (TEXT DEFAULT 'HK261')`, `exam_date (DATE NULL)`, `created_at`
4. **`calendar_events`** *(Tab 1 — Lịch cỡ lớn & Sự kiện trường)*:
   - `id (UUID PK)`, `user_id (UUID FK)`, `course_id (UUID FK NULL)`, `event_date (DATE)`, `event_time (TEXT)`, `title (TEXT)`, `event_type (TEXT CHECK IN ('exam','deadline','lab','study'))`, `created_at`

### Nhóm B — Database Học liệu, Hybrid RAG, GraphView & Exam DNA (M1 sở hữu ghi)
5. **`documents`**:
   - `id (UUID PK)`, `course_id (UUID FK)`, `user_id (UUID FK)`
   - `doc_type (TEXT CHECK IN ('slides', 'curr', 'exam'))` *(hỗ trợ `auto` khi upload, lưu loại đã nhận diện)*
   - `filename (TEXT)`, `storage_uri (TEXT)`, `sha256_hash (TEXT)` *(Unique per `course_id`)*
   - `page_count (INT)`, `status (TEXT CHECK IN ('UPLOADED','PARSING_PAGES','EMBEDDING_CHUNKS','EXTRACTING_GRAPH','READY','FAILED'))`
   - `failed_step (TEXT NULL)`, `error_message (TEXT NULL)`, `created_at`
6. **`document_chunks`**:
   - `id (UUID PK)`, `document_id (UUID FK)`, `course_id (UUID FK)`, `page_number (INT)`, `section_title (TEXT)`
   - `contextual_prefix (TEXT)`, `content (TEXT)`
   - `content_tsv (TSVECTOR GENERATED ALWAYS)` *(GIN index, `simple` + `unaccent`)*
   - `embedding (vector(768))` *(HNSW index `vector_cosine_ops`, `gemini-embedding-001`)*
7. **`concept_nodes`** *(Tab 5 GraphView — hiển thị trực tiếp cả Mastery & Exam Weight)*:
   - `id (UUID PK)`, `course_id (UUID FK)`, `concept_key (TEXT)` *(Unique per course)*
   - `label (TEXT)`, `summary (TEXT)`, `chapter (TEXT)`
   - `exam_weight (FLOAT DEFAULT 0.0)`, `is_exam_hotspot (BOOLEAN DEFAULT FALSE)`
   - `source_citations_json (JSONB)`, `pos_x (FLOAT DEFAULT 0)`, `pos_y (FLOAT DEFAULT 0)`
8. **`concept_edges`**:
   - `id (UUID PK)`, `course_id (UUID FK)`, `source_node_id (UUID FK)`, `target_node_id (UUID FK)`
   - `edge_type (TEXT CHECK IN ('PREREQUISITE', 'PART_OF', 'RELATED'))`, `weight (FLOAT DEFAULT 1.0)`
9. **`exam_dna_reports`**:
   - `id (UUID PK)`, `course_id (UUID FK UNIQUE)`, `analyzed_exams_count (INT)`, `summary_json (JSONB)`, `updated_at`

### Nhóm C — Workspace Lessons, Exam Studio, Mastery, FSRS-6, Calendar, Gamification & Chat (M2 sở hữu ghi)
10. **`user_concept_mastery`**:
    - `user_id (UUID)`, `concept_node_id (UUID)`, `PRIMARY KEY (user_id, concept_node_id)`
    - `mastery_score (FLOAT DEFAULT 0.0)`, `attempts_count (INT DEFAULT 0)`, `last_practiced_at (TIMESTAMPTZ)`
11. **`concept_lessons`** *(Tab 3 Workspace — Cache bài giảng 3 phần + 4 câu Quiz đóng sách để không tốn tiền sinh lại)*:
    - `id (UUID PK)`, `course_id (UUID FK)`, `concept_node_id (UUID FK UNIQUE)`
    - `title (TEXT)`, `lesson_json (JSONB)` *(gồm 3 phần: lý thuyết cốt lõi, minh họa + Mermaid, thực chiến đề thi)*
    - `quiz_json (JSONB)` *(đúng 4 câu kiểm tra hiểu bài)*, `citation (TEXT)`, `updated_at`
12. **`flashcards`** *(Tab 6 Active Recall + FSRS-6)*:
    - `id (UUID PK)`, `course_id (UUID FK)`, `user_id (UUID FK)`, `concept_node_id (UUID FK NULL)`
    - `front (TEXT)`, `back (TEXT)`, `citation (TEXT NULL)`, `fsrs_state_json (JSONB)`, `due_at (TIMESTAMPTZ)`, `created_at`
13. **`mock_exams`** *(Tab 4 Set Đề Thi AI — chia Môn + Giữa kỳ/Cuối kỳ + Cài đặt dung lượng/độ khó)*:
    - `id (UUID PK)`, `course_id (UUID FK)`, `user_id (UUID FK)`
    - `period (TEXT CHECK IN ('midterm', 'final'))`
    - `difficulty (TEXT CHECK IN ('basic', 'sample_match', 'hard', 'weak_focus'))`
    - `based_on_sample (BOOLEAN DEFAULT TRUE)`, `sample_source (TEXT NULL)`
    - `title (TEXT)`, `question_count (INT)`, `duration_minutes (INT)`
    - `questions_json (JSONB)`, `answers_json (JSONB NULL)`, `flagged_ids (TEXT[] DEFAULT '{}')`
    - `score (FLOAT NULL)`, `status (TEXT CHECK IN ('READY', 'SUBMITTED'))`, `created_at`
14. **`study_schedules`** *(Tab 2 Lịch & Kế hoạch)*:
    - `id (UUID PK)`, `user_id (UUID FK)`, `course_id (UUID FK)`, `concept_node_ids (UUID[])`, `title (TEXT)`
    - `scheduled_date (DATE)`, `duration_minutes (INT)`, `priority_score (FLOAT)`
    - `status (TEXT CHECK IN ('PLANNED', 'IN_PROGRESS', 'DONE', 'SKIPPED'))`, `proposal_id (TEXT NULL UNIQUE)`
15. **`user_daily_activity`** *(Top Bar Streak Popover + Tab 6 Daily Quest & Badges — \$0 AI)*:
    - `user_id (UUID)`, `activity_date (DATE)`, `PRIMARY KEY (user_id, activity_date)`
    - `focus_minutes (INT DEFAULT 0)`, `recall_completed (INT DEFAULT 0)`, `tasks_completed (INT DEFAULT 0)`
16. **`chat_sessions` & `chat_messages`** *(Agent Orb + Tab 7 QnA + Tab 3 Lesson Chat)*:
    - `chat_sessions`: `id (UUID PK)`, `user_id`, `course_id`, `channel ('agent_orb'|'qna'|'lesson')`, `title`, `created_at`
    - `chat_messages`: `id (UUID PK)`, `session_id`, `role ('user'|'assistant')`, `content_md`, `ui_actions_json`, `citations_json`, `created_at`
17. **`agent_proposals`** *(HITL Idempotent Actions)*:
    - `proposal_id (TEXT PK)`, `user_id`, `course_id`, `action_type`, `payload_json (JSONB)`, `status ('PENDING'|'CONFIRMED'|'REJECTED')`, `created_at`
18. **`token_usage_logs`** *(M0 FinOps \$5 Guard)*:
    - `id (UUID PK)`, `user_id`, `module ('m1'|'m2')`, `model_id`, `input_tokens`, `output_tokens`, `thoughts_tokens`, `cached_tokens`, `estimated_usd (NUMERIC(10,6))`, `created_at`

---

## 3. Internal Service Interfaces (M0 & M1 → M2)

### M0 — `VertexGateway` (`backend/core/vertex_gateway.py`)
- `generate_text(prompt, *, task_tier: Literal["lite","standard","reasoning"], system_instruction, response_schema=None, tools=None, max_output_tokens=1024, user_id, module)`
- `generate_multimodal(parts, *, task_tier="standard", enable_code_execution=False, response_schema=None, user_id, module)`
- `embed_texts(texts: list[str], *, task_type="RETRIEVAL_DOCUMENT", output_dim=768, user_id, module) -> list[list[float]]`
- `get_budget_status() -> BudgetStatus`

### M1 — `KnowledgeService` (`backend/modules/knowledge/service.py`)
- `hybrid_search(course_id: UUID, query: str, top_k: int = 6) -> list[SearchChunkDTO]`
- `get_course_graph(course_id: UUID) -> GraphDTO`
- `get_prerequisite_chain(course_id: UUID, concept_node_id: UUID, max_depth: int = 4) -> list[ConceptNodeDTO]`
- `get_exam_dna(course_id: UUID) -> ExamDnaDTO | None`

---

## 4. Hợp đồng REST API (`/api/v1/*`)

> Chuẩn lỗi chung: `{"error": {"code": "VALIDATION_ERROR|BUDGET_EXCEEDED|NOT_FOUND|UPSTREAM_AI_ERROR", "message": "...", "details": {...}}}`

### Nhóm M0 (Auth, Core, Profile, Courses & Calendar Events)
- `POST /api/v1/auth/login` *(body: `{email, password?}`)* → Trả JWT HS256 + `user`.
- `GET  /api/v1/health` → Trạng thái Backend, `pgvector`, `mockAi`, FinOps Budget Status.
- `GET  /api/v1/profile` / `PUT /api/v1/profile` → Đọc & cập nhật hồ sơ (`major`, `learningStyle`, `targetGpa`, `semanticContext`).
- `GET  /api/v1/courses` / `POST /api/v1/courses` → Liệt kê / tạo môn học (kèm `semester`, `examDate`).
- `GET  /api/v1/calendar/events` / `POST /api/v1/calendar/events` → Đọc / thêm sự kiện trường (Tab 1).

### Nhóm M1 (Database, Folder Upload Auto-Classify, Hybrid Search, Graph & Exam DNA)
- `POST /api/v1/courses/{course_id}/documents` *(multipart: `file`, `doc_type=auto|slides|curr|exam`)* → Trả `202 Accepted` kèm `detectedDocType`, `deduplicated`.
- `POST /api/v1/courses/{course_id}/documents/batch` *(multipart: `files[]`, max 10 files/batch, `doc_type=auto`)* → Hỗ trợ tải nguyên Folder, tự phân loại từng file.
- `GET  /api/v1/courses/{course_id}/documents` / `POST .../documents/{doc_id}/retry`.
- `POST /api/v1/courses/{course_id}/search` *(body: `{query, topK}`)* → Hybrid RRF Search.
- `GET  /api/v1/courses/{course_id}/graph` → `nodes` (kèm `examWeight`, `isExamHotspot`, `masteryScore`, `heatmapColor`) & `edges`.
- `GET  /api/v1/courses/{course_id}/exam-dna` → Báo cáo Exam DNA.

### Nhóm M2 (Workspace Lessons, Exam Studio, Agent SSE, QnA Socratic, Active Recall, Gamification & Plans)
- `POST /api/v1/schedules/{schedule_id}/lessons` → Trả danh sách `LessonConceptUnit[]` (3 phần tổng hợp + 4 câu quiz; cache trong `concept_lessons`).
- `POST /api/v1/lessons/{lesson_id}/quiz/submit` *(body: `{answers}`)* → Chấm 4 câu đóng sách (\$0 AI) + cập nhật `user_concept_mastery`.
- `GET  /api/v1/courses/{course_id}/mock-exams` *(query: `period?=midterm|final`)* → Danh sách Set Đề Thi của môn.
- `POST /api/v1/courses/{course_id}/mock-exams/generate` *(body: `{period, difficulty, questionCount, followSampleExam}`)* → Sinh đề thi AI theo batch <= 15 câu/lượt + lưu vào `mock_exams`.
- `POST /api/v1/mock-exams/{exam_id}/submit` *(body: `{answers, flaggedIds?}`)* → Chấm điểm (\$0 AI) + cập nhật Heatmap.
- `POST /api/v1/courses/{course_id}/chat/stream` *(body: `{sessionId?, channel, message, activeNodeIds?}`)* → Dual-Channel Typed SSE.
- `POST /api/v1/proposals/{proposal_id}/confirm` / `reject` → HITL 1-click idempotent.
- `POST /api/v1/courses/{course_id}/socratic-snap` *(multipart: `image?`, `codeText?`, `problemStatement`, `conceptNodeId?`)* → Generate–Verify–Guide (`code_execution`) phục vụ Tab 7 QnA.
- `GET  /api/v1/flashcards/due` *(query: `courseId?`)* / `POST /api/v1/courses/{course_id}/flashcards/generate` / `POST /api/v1/flashcards/{card_id}/review`.
- `GET  /api/v1/gamification/summary` & `POST /api/v1/gamification/focus-log` *(body: `{minutes}`)* → Streak 28 ngày, Daily Active Recall progress, Pomodoro minutes & Badges (\$0 AI).
- `GET  /api/v1/calendar/schedules` / `POST /api/v1/courses/{course_id}/calendar/auto-plan` / `PATCH /api/v1/calendar/schedules/{id}`.
- `POST /api/v1/mermaid/repair` *(body: `{brokenCode, parserError}`)* → Tự sửa 1 lượt bằng `flash-lite`.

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
