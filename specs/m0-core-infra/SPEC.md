# SPEC — M0: Coordinator, Core Infrastructure & FinOps Gateway

- **Owner:** Lead (Bạn) + Coordinator AI
- **Exclusive Write Scope:** `docker-compose.yml`, `backend/core/`, `backend/db/`, `backend/main.py`, `specs/00-shared-contracts.md`, `specs/m0-core-infra/`, `AGENTS.md`, `SPECS.md`, `CHECKPOINTS.md`, `.agents/`, `.github/`
- **Shared Contract:** [specs/00-shared-contracts.md](../00-shared-contracts.md)

---

## 1. Mục tiêu Module
Xây dựng nền tảng hạ tầng **Localhost 1-lệnh (`docker compose up`)**, lớp kết nối Google AI duy nhất có cơ chế chống sập & bảo vệ ngân sách \$5 USD, và bộ khung FastAPI/DB sạch để M1, M2, M3 tích hợp trơn tru không xung đột.

## 2. Yêu cầu Kỹ thuật Chi tiết

### 2.1. Hạ tầng Localhost (`docker-compose.yml`)
- PostgreSQL 16 dùng image `pgvector/pgvector:pg16`, tự động kích hoạt extension `vector`, `unaccent`, `pgcrypto`.
- Biến môi trường rõ ràng trong `.env.example`: `DATABASE_URL`, `GOOGLE_GENAI_USE_VERTEXAI=true`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `MOCK_AI=true`, `BUDGET_SOFT_CAP_USD=3.50`, `BUDGET_HARD_CAP_USD=4.50`.
- Hỗ trợ chạy Backend FastAPI & Frontend Next.js nhanh trên host (hot reload) kết nối tới Postgres Docker.

### 2.2. Database Core, `CamelModel` & Migrations (`backend/db/`, `backend/core/schemas.py`)
- Khởi tạo đầy đủ **19 nhóm bảng chuẩn** theo `specs/00-shared-contracts.md` **v2.1** bằng Alembic (`0001_initial_schema` + `0002_journals_onboarding_sync`) + SQLAlchemy 2.0 async (bao gồm `learning_journals`, `onboarding_completed`/`background_summary` trên `user_profiles` không ép style tags, và cột đồng bộ Google Calendar trên `calendar_events`).
- Cung cấp `CamelModel(BaseModel)` tại `backend/core/schemas.py` (`alias_generator=to_camel, populate_by_name=True`) để mọi JSON đi qua mạng thống nhất `camelCase` khớp 100% Frontend M3.
- Tạo sẵn index HNSW cho `document_chunks.embedding` và GIN cho `document_chunks.content_tsv` (`immutable_unaccent`).
- Cung cấp `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/profile/onboarding` (JWT HS256 cục bộ + seed `demo_user`, 2 môn mẫu HCMUT và nhật ký giải đề mẫu).

### 2.3. `VertexGateway` (`backend/core/vertex_gateway.py`)
- **Duy nhất 1 nơi khởi tạo `google.genai.Client`** trong toàn repo.
- **Tắt retry ngầm của SDK**, tự bọc **Circuit Breaker (Closed/Open/Half-Open)** + **Exponential Backoff with Full Jitter** cho lỗi `429`/`500`/`503`/timeout (tuyệt đối không retry/fallback cho `400`).
- **Model Fallback Chain (100% Google AI):** `gemini-2.5-flash (us-central1)` → `gemini-2.5-flash (global)` → `gemini-2.5-flash-lite (global)`.
- **FinOps \$5 Ledger:** Sau mỗi lệnh gọi, ghi bản ghi vào `token_usage_logs`.
  - Khi tổng `estimated_usd >= 3.50`: tự động ép mọi yêu cầu không thiết yếu xuống `gemini-2.5-flash-lite` và tắt Thinking.
  - Khi tổng `estimated_usd >= 4.50`: chặn các request sinh mới tốn kém (`BUDGET_EXCEEDED`), bảo toàn \$0.50 quỹ demo.
- **Chế độ `MOCK_AI=true`:** Trả dữ liệu giả lập chuẩn schema (kể cả streaming SSE, JSON schema, vector 768d xác định) để M1/M2/M3 chạy test và dev UI tốn **\$0**.

### 2.4. Core Endpoints, Extensible Module Hooks & Localhost-First Deploy (`backend/main.py`, `backend/Dockerfile`)
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/health` (trả cả trường phẳng khớp M3 lẫn object `budget`), `GET/PUT /api/v1/profile`, `POST /api/v1/profile/onboarding`, `GET/POST /api/v1/courses`, `GET/POST/PATCH/DELETE /api/v1/calendar/events`, `POST /api/v1/calendar/google/sync`, `GET/POST/PATCH/DELETE /api/v1/journals`, `GET /api/v1/journals/exam-progress`.
- **Auto-Discovery Router Mounting (Mở rộng không conflict):** `backend/main.py` tự động nạp router từ `backend.modules.knowledge.router` (M1), `backend.modules.agents.router` & `backend.modules.learning.router` (M2) nếu module đã tồn tại — giúp M1/M2 phát triển độc lập trong thư mục riêng mà không cần sửa `backend/main.py`.
- **Shared Protocols, Upload Limits & Stub (`backend/core/contracts.py`, `backend/core/stubs.py`, `backend/core/dependencies.py`):** Cung cấp `KnowledgeServiceProtocol`, `StorageAdapterProtocol`, hằng số upload batch đã chốt (`10` files / `15 MiB` / `80` pages), và `StubKnowledgeService` mặc định để M2 phát triển song song ngay cả khi M1 chưa xong.
- **Localhost-First Verification → Basic Deployment:** Toàn bộ luồng chính được kiểm thử toàn vẹn trên Localhost trước khi deploy lên Cloudflare Pages + Google Cloud Run (`ALLOWED_ORIGINS` động, `backend/Dockerfile`, `deploy/CLOUD_SHELL_DEPLOY.md`).

## 3. Tiêu chí Nghiệm thu (Acceptance Criteria)
- [ ] `docker compose up -d postgres` + `alembic upgrade head` chạy sạch trên máy mới.
- [ ] Unit test chứng minh: (1) `MOCK_AI=true` trả schema hợp lệ tốn \$0, (2) Circuit Breaker mở khi gặp lỗi `503` liên tiếp, (3) không fallback với `400`, (4) FinOps Ledger tự động downgrade/chặn đúng ngưỡng \$3.50 và \$4.50.
- [ ] `GET /api/v1/health` trả `200 OK` kèm trạng thái `pgvector=true` và `budget_remaining_usd`.
