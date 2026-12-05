# HANDOFF — M0: Core Infra, FinOps Gateway & Deploy Foundation

> Cập nhật file này ở cuối mỗi phiên làm việc và trước khi mở PR để phiên AI tiếp theo (hoặc đồng đội) tiếp quản liền mạch không mất ngữ cảnh.

- **Module:** `M0 — Core Infra & Coordinator`
- **Cập nhật lần cuối:** 2026-12-05
- **Nhánh Git:** `feat/m0-core-scaffold` → merged `main`
- **Trạng thái hiện tại:** `DONE_VERIFIED` (Core Infra `M0-CP1`..`M0-CP4` hoàn tất, mở khóa toàn bộ M1 & M2)

## 1. Đã hoàn thành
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
