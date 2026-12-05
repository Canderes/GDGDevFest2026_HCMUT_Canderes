# HANDOFF — M0: Core Infra, FinOps Gateway & Deploy Foundation

> Cập nhật file này ở cuối mỗi phiên làm việc và trước khi mở PR để phiên AI tiếp theo (hoặc đồng đội) tiếp quản liền mạch không mất ngữ cảnh.

- **Module:** `M0 — Core Infra & Coordinator`
- **Cập nhật lần cuối:** 2026-12-05
- **Nhánh Git:** `main` (đã hội tụ M0 + M2 PR #5 + M3 PR #4)
- **Trạng thái hiện tại:** `DONE_VERIFIED` (Core Infra + Complete Core Demo Backend + Deploy Hardening hoàn tất 100%: **50/50 Backend pytest** + **26/26 Frontend Vitest** PASS; giữ nguyên `backend/modules/knowledge/` để M1 merge CP5 không xung đột)

## 1. Đã hoàn thành
- **Hoàn thiện Core Demo Backend & DB (trong lúc chờ M1 hoàn tất CP5 Exam DNA):**
  - **Study Planner & Backtracking (`backend/modules/learning/planner_service.py`):** `GET /api/v1/calendar/schedules`, `POST /api/v1/courses/{course_id}/calendar/auto-plan` (tính điểm ưu tiên `max(exam_weight, 0.2) * (1 - mastery) * urgency` + prerequisite backtracking), `PATCH /api/v1/calendar/schedules/{schedule_id}` (tự động ghi `milestone` Auto-Journal khi hoàn thành `DONE`).
  - **Workspace 3-in-1 Cached Lessons + 4Q Closed-Book Quiz (`backend/modules/learning/lesson_service.py`):** `POST /api/v1/schedules/{schedule_id}/lessons` (lazy generate 1 lần và cache vĩnh viễn vào `concept_lessons`), `POST /api/v1/lessons/{lesson_id}/quiz/submit` (chấm điểm deterministic 4 câu, cập nhật Mastery EMA `alpha=0.25`, tự động ghi `study_reflection` Auto-Journal).
  - **HITL Proposals & 1-Shot Mermaid Self-Healing (`backend/modules/agents/proposals_and_mermaid.py`):** `POST /api/v1/proposals/{id}/confirm|reject` (idempotent, tự tạo lịch/cập nhật DB khi confirm) và `POST /api/v1/mermaid/repair` (1-shot sửa lỗi cú pháp Mermaid qua `flash-lite`, `max_output_tokens=512`).
  - **Cross-Dialect DB & Starter Seed (`backend/db/models.py`, `backend/db/seed.py`):** `UuidListType(TypeDecorator)` cho `StudySchedule.concept_node_ids` (`UUID[]` native trên PostgreSQL 16 + JSON list trên SQLite test) và seed sẵn 2 `StudySchedule` mẫu (`CO2003` & `MT1003`) nối với `concept_nodes` thật.
  - **Tests:** Bổ sung `test_planner_and_lessons_api.py` & `test_proposals_and_mermaid_api.py` → **50/50 Backend pytest PASS** (`MOCK_AI=true`, \$0 token).
- **Deploy & DB Hardening (Đợt hoàn thiện trước khi lên Staging):**
  - Chuẩn hóa tự động `DATABASE_URL` cho Neon/Supabase (`postgres://` → `postgresql+asyncpg://`, `sslmode=require` → `ssl=require`, bỏ `channel_binding`) tại `backend/core/config.py`, `backend/db/session.py`, `backend/alembic/env.py`.
  - Bổ sung xoay vòng **`GOOGLE_BACKUP_API_KEYS`** (hỗ trợ cả `vertex:<key>` lẫn `gemini:<key>`) tự động failover khi key/project chính bị `429`/`403`/`503` (vẫn cấm fallback trên `400`).
  - Bổ sung `concept_nodes` & `concept_edges` thật cho môn `MT1003` trong `backend/db/seed.py` để tránh lỗi FK `user_concept_mastery` trên Postgres 16.
- **Contract v2.1 & Quyết định PR #2 (M1) / PR #1 (M3):**
  - Chốt cứng Batch Upload (`files`, `doc_type`, `MAX_BATCH_UPLOAD_FILES=10`, `MAX_UPLOAD_FILE_BYTES=15 MiB`, `MAX_PDF_PAGES=80`, response `400` / `202 {items, rejected[{index, filename, code, reason}]}` / `422|429|503`).
  - Duyệt và cài sẵn `pymupdf>=1.24.0` + `Pillow>=10.4.0` vào `backend/requirements.txt` & `backend/pyproject.toml`.
  - Đồng bộ `GET /api/v1/health` trả đủ cả trường phẳng (`budgetUsedUsd`, `budgetCapUsd`, `budgetTier`) khớp M3 Zod lẫn object `budget` chi tiết.
  - Bổ sung Migration `0002_journals_onboarding_sync`: bảng `learning_journals` (Exam Progress Journal + User Reflections), cột `onboarding_completed` / `background_summary` / `google_calendar_connected` trên `user_profiles` (loại bỏ bắt buộc style tags), và cột đồng bộ Google Calendar (`source`, `external_event_id`, `sync_status`) trên `calendar_events`.
  - Triển khai đủ endpoint M0 mới: `POST /api/v1/auth/register`, `POST /api/v1/profile/onboarding`, `PATCH/DELETE /api/v1/calendar/events/{id}`, `POST /api/v1/calendar/google/sync`, `GET/POST/PATCH/DELETE /api/v1/journals`, `GET /api/v1/journals/exam-progress`.
  - Định hướng trọng tâm P0 Core Flow (Tabs 1–5 + Onboarding/Journals + Agent Orb); tạm hoãn đầu tư sâu 2 tính năng ngoài lề (Tab 6 Active Recall/Badges & Tab 7 QnA Socratic Snap → `P2 DEFERRED`); **kiểm thử toàn vẹn Localhost trước khi deploy**.
- **Docker & Database (`docker-compose.yml`, `docker/postgres/init.sql`, `backend/db/`):**
  - PostgreSQL 16 + `pgvector` + `unaccent` (`immutable_unaccent`) + `pgcrypto`.
  - Đầy đủ **18 nhóm bảng chuẩn** theo `specs/00-shared-contracts.md` v2 (`backend/db/models.py`), tương thích cả PostgreSQL 16 (production/Docker) và SQLite async (unit test siêu tốc).
  - Alembic migration `0001_initial_schema.py` tạo đủ bảng, cột `content_tsv` GENERATED (`simple` + `unaccent`), **GIN index**, **HNSW cosine index (`vector(768)`)** và các ràng buộc duy nhất (`sha256_hash`, `concept_key`, `proposal_id`).
  - Script seed HCMUT idempotent (`backend/db/seed.py`: `demo_user`, profile, `CO2003`, `MT1003`, `calendar_events`, 2 starter `concept_nodes`).
- **`VertexGateway` (`backend/core/vertex_gateway.py`):**
  - Duy nhất 1 nơi khởi tạo `google.genai.Client` trong toàn repo.
  - 3-State Circuit Breaker (`CLOSED`/`OPEN`/`HALF_OPEN`), Exponential Backoff + Full Jitter chỉ cho lỗi transient (`429`/`500`/`503`/timeout), **cấm retry/fallback với HTTP `400`**.
  - Fallback Chain 100% Google AI (`gemini-2.5-flash us-central1 → global → gemini-2.5-flash-lite global`).
  - FinOps Guard \$5 USD/người (`\$3.50` tự chuyển `DEGRADED_LITE` + tắt thinking; `\$4.50` chặn `BUDGET_EXCEEDED` giữ quỹ demo).
  - Chế độ `MOCK_AI=true` trả schema hợp lệ, vector 768d xác định (unit-normalized) tốn **\$0**.
- **Core API, Auth & Điểm mở rộng Plug-and-Play (`backend/core/`, `backend/main.py`):**
  - `CamelModel` tự động serialize/deserialize `camelCase` khớp 100% Frontend M3.
  - Local JWT HS256 (`POST /api/v1/auth/login`), `GET /api/v1/health`, `GET/PUT /api/v1/profile`, `GET/POST /api/v1/courses`, `GET/POST /api/v1/calendar/events`.
  - **Auto-discovery router mounting** cho `backend/modules/knowledge/router.py` (M1), `backend/modules/agents/router.py` & `backend/modules/learning/router.py` (M2) — không cần sửa `backend/main.py`.
  - `KnowledgeServiceProtocol` + `StorageAdapterProtocol` (`backend/core/contracts.py`), `LocalStorageAdapter` (`backend/core/storage.py`), và `StubKnowledgeService` (`backend/core/stubs.py`) tự động nhường chỗ khi M1 cài `KnowledgeService`.
- **Basic Deployment & CI (`backend/Dockerfile`, `deploy/CLOUD_SHELL_DEPLOY.md`, `.github/workflows/ci.yml`):**
  - Hỗ trợ CORS động (`ALLOWED_ORIGINS` + regex `https://*.pages.dev`), `SSE_RESPONSE_HEADERS` chống buffer proxy, Dockerfile chuẩn Google Cloud Run, và tài liệu triển khai **Cloudflare Pages + Google Cloud Shell (Cloud Run) + Neon/Supabase Free**.

## 2. Việc cần làm tiếp theo (Giai đoạn điều phối & Deploy)
1. **Lead (M0):** Chạy phần 1–3 trong `deploy/CLOUD_SHELL_DEPLOY.md` trên **Google Cloud Shell** để đưa Backend "walking skeleton" lên Cloud Run (nối Neon/Supabase) và bật Budget Alert \$5.
2. **Thành viên Cloudflare + M3:** Kết nối Cloudflare Pages với `frontend/` (`output: "export"`, `out/`) để có link web live ngay hôm nay.
3. **M0 Review PR (`M0-CP5`):** Thẩm định 6 cổng bằng skill `coordinator-pr-review` cho các PR incoming từ M1, M2, M3 và chạy `sota-eval-and-smoke-test` trước ngày demo.

## 3. Lưu ý kỹ thuật cho M1, M2, M3
- **M1:** Tạo `backend/modules/knowledge/router.py` (export `router = APIRouter(...)`) và `backend/modules/knowledge/service.py` (class `KnowledgeService` bám `KnowledgeServiceProtocol`). Không cần sửa `backend/main.py`.
- **M2:** Tạo `backend/modules/agents/router.py` và `backend/modules/learning/router.py` (mỗi file export `router = APIRouter(...)`). Dùng `Depends(get_knowledge_service)`, `Depends(get_gateway)`, `Depends(get_current_user_id)` và `SSE_RESPONSE_HEADERS` từ `core.dependencies`.
- **M3:** Có thể kết nối ngay `GET /api/v1/health`, `/auth/login`, `/profile`, `/courses`, `/calendar/events` từ `localhost:8000` hoặc Cloud Run URL.

## 4. Contract Change Requests (Đang chờ xử lý)
- *(Không có — toàn bộ Contract v2 & Deploy Topology đã được đồng bộ)*
