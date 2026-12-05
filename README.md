# Canderes StudyOS — Personal Second Brain cho Sinh viên Việt Nam

> **GDG DevFest 2026 HCMUT — Team Canderes (4 Thành viên + 4 AI Agents)**
> Kiến trúc **100% Google AI Models** • **Ngân sách \$5 USD / thành viên (DevFest Credits)** • **Deploy Cơ bản: Cloudflare Pages + Google Cloud Run (qua Cloud Shell) + Neon/Supabase `pgvector`**

---

## 1. Kiến trúc Dự án & Bản đồ Điều hướng

| Tài liệu | Mục đích |
| :--- | :--- |
| [AGENTS.md](./AGENTS.md) | **Luật gốc** — Phân vai 4 module (`M0`–`M3`), ranh giới file độc quyền, quy trình 5 bước & luật Review PR |
| [SPECS.md](./SPECS.md) | **Bản đồ liên kết trung tâm** tới mọi Spec, Contract, Handoff, Checkpoint, Rules & Skills |
| [specs/00-shared-contracts.md](./specs/00-shared-contracts.md) | **Single Source of Truth (v2.1)** — 19 nhóm bảng (`pgvector`), Batch Upload khóa cứng, Onboarding/Journals, JSON `camelCase`, REST & SSE |
| [specs/01-execution-plan-and-extensibility.md](./specs/01-execution-plan-and-extensibility.md) | **Kế hoạch Triển khai Song song** — Trọng tâm P0 Core Flow, Auto-Journal (`\$0` AI) & Quyền mở rộng tối ưu hiệu suất cho 4 Agents |
| [deploy/CLOUD_SHELL_DEPLOY.md](./deploy/CLOUD_SHELL_DEPLOY.md) | **Hướng dẫn Deploy Cơ bản** — Google Cloud Shell → Cloud Run + Cloudflare Pages + Neon/Supabase Free |
| [CHECKPOINTS.md](./CHECKPOINTS.md) | Bảng trạng thái toàn dự án, FinOps Tracker & Nhật ký lỗi liên module |
| [docs/README.md](./docs/README.md) | Kho 12 tài liệu nghiên cứu Vertex AI API, Phạm vi sản phẩm & Kỹ thuật SOTA |

---

## 2. Phân công Vai trò & Điểm Mở rộng (Plug-and-Play cho 4 Agents)

Nền tảng **M0 Core Infra** đã được thiết kế mở để **M1, M2 và M3 chạy song song không conflict**:
- `backend/main.py` **tự động phát hiện & mount router** của M1 (`backend/modules/knowledge/router.py`) và M2 (`backend/modules/agents/router.py`, `backend/modules/learning/router.py`) — M1 & M2 **không bao giờ phải sửa `backend/main.py`**.
- `backend/core/dependencies.py` cung cấp sẵn `get_db`, `get_gateway`, `get_knowledge_service` (tự dùng `StubKnowledgeService` khi M1 chưa xong và tự chuyển sang `KnowledgeService` thật ngay khi M1 tạo file!), `get_storage_adapter`, `get_current_user_id`.
- Toàn bộ 18 bảng ORM đã có tại `backend/db/models.py` và DTO/Protocol liên module tại `backend/core/contracts.py`.

| Thành viên | Module | Phạm vi sở hữu (Exclusive Write Scope) | Nhánh Git | Trạng thái hiện tại |
| :--- | :--- | :--- | :--- | :--- |
| **Lead (M0)** | Core Infra, FinOps Gateway & Deploy | `docker-compose.yml`, `deploy/`, `backend/core/`, `backend/db/`, `backend/main.py`, `backend/Dockerfile`, `specs/00-shared-contracts.md`, `.agents/`, `.github/` | `feat/m0-*` | **Core Scaffold DONE** — Sẵn sàng Review PR & Deploy Cloud Run |
| **Member 2 (M1)** | Knowledge, Hybrid RAG & Exam DNA | `backend/modules/knowledge/`, `backend/tests/knowledge/`, `specs/m1-knowledge-rag/` | `feat/m1-*` | **READY_FOR_IMPL** — Pull `main` và bắt đầu ngay |
| **Member 3 (M2)** | Agents, Lessons, Exam Studio, FSRS-6 & QnA | `backend/modules/agents/`, `backend/modules/learning/`, `backend/tests/agents/`, `backend/tests/learning/`, `specs/m2-agents-learning/` | `feat/m2-*` | **READY_FOR_IMPL** — Có sẵn `StubKnowledgeService`, bắt đầu ngay |
| **Member 4 (M3)** | Frontend Second Brain OS (Next.js) | `frontend/`, `specs/m3-frontend-canvas/` | `feat/m3-*` | **UI_LOCKED** — Sẵn sàng deploy Cloudflare Pages & nối API v2 |

---

## 3. Hướng dẫn Khởi chạy Nhanh trên Máy Cá nhân (5 phút, \$0 token)

### Bước 1: Clone repo & Mở đúng thư mục gốc
```bash
git clone https://github.com/Canderes/GDGDevFest2026_HCMUT_Canderes.git
cd GDGDevFest2026_HCMUT_Canderes
```
> **QUAN TRỌNG:** Mở IDE (Antigravity / Cursor / VS Code) ở **đúng thư mục gốc `GDGDevFest2026_HCMUT_Canderes`** để AI Agent tự động nạp `AGENTS.md`, `.agents/rules/` và `.agents/skills/`.

### Bước 2: Chạy Backend Core + PostgreSQL (`pgvector`)
```bash
# 1. Bật PostgreSQL 16 + pgvector + unaccent bằng Docker
cp .env.example .env
docker compose up -d postgres

# 2. Cài môi trường Python 3.11+ cho Backend
python3.11 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt

# 3. Chạy Migration 18 bảng + Seed dữ liệu mẫu HCMUT
cd backend
alembic upgrade head
python3 -m db.seed

# 4. Chạy test Core (tốn $0 với MOCK_AI=true) & khởi động API server
MOCK_AI=true pytest tests/core -v
uvicorn main:app --reload --port 8000
```
Mở **`http://localhost:8000/docs`** (OpenAPI Swagger) và **`http://localhost:8000/api/v1/health`**.

### Bước 3: Chạy Frontend Prototype (hoặc nối trực tiếp Backend)
```bash
cd frontend
cp .env.example .env.local
npm install
npm run typecheck && npm test
npm run dev
```
Mở **`http://localhost:3000`**. Khi muốn nối thật với FastAPI, đổi `NEXT_PUBLIC_USE_MOCK=false` trong `frontend/.env.local`.

### Bước 4: Deploy Cơ bản (Chỉ chạy SAU KHI kiểm tra toàn vẹn Localhost)
> **Lưu ý quan trọng:** Toàn bộ các module M0–M3 bắt buộc phải chạy tích hợp và kiểm chứng toàn vẹn trên **Localhost (`docker compose` + FastAPI `:8000` + Next.js `:3000`)** trước, sau đó mới đẩy deploy lên **Cloudflare Pages + Google Cloud Run**.

Xem hướng dẫn từng lệnh copy-paste tại **[deploy/CLOUD_SHELL_DEPLOY.md](./deploy/CLOUD_SHELL_DEPLOY.md)**.
- **Chiến lược quản lý \$5 USD Credits / người:** Mỗi thành viên có \$5 trên GCP Project cá nhân để tự do test live khi cần; luôn giữ `MOCK_AI=true` trong unit test; riêng GCP Project Demo chung của nhóm được bảo vệ cứng ở mốc `BUDGET_HARD_CAP_USD=4.50` cho ngày chấm giải.

---

## 4. Prompt Khởi động Chuẩn cho AI của Từng Thành viên (Copy & Paste)

### Dành cho Member 2 (AI phụ trách M1 — Knowledge, RAG & Exam DNA)
> *"Bạn đóng vai kỹ sư AI phụ trách **Module M1** trong repo này. Hãy đọc `AGENTS.md`, `.agents/rules/*`, `specs/00-shared-contracts.md` (v2.1), `specs/01-execution-plan-and-extensibility.md`, `backend/core/contracts.py`, `backend/db/models.py` và `specs/m1-knowledge-rag/{SPEC,HANDOFF,CHECKPOINTS}.md`. M0 đã chốt Batch Upload (`files`, `10` file / `15 MiB` / `80` trang, partial reject) và cài sẵn `pymupdf` + `Pillow`. Bạn được khuyến khích tự do tối ưu thuật toán/caching/concurrency nội bộ trong `backend/modules/knowledge/` để đạt hiệu suất cao nhất, miễn giữ đúng Contract v2.1 và pass test với `MOCK_AI=true` trước khi mở PR."*

### Dành cho Member 3 (AI phụ trách M2 — Agents, Workspace Lessons, Exam Studio & Planner)
> *"Bạn đóng vai kỹ sư AI phụ trách **Module M2** trong repo này. Hãy đọc `AGENTS.md`, `.agents/rules/*`, `specs/00-shared-contracts.md` (v2.1), `specs/01-execution-plan-and-extensibility.md`, `backend/core/journal_service.py`, `backend/core/dependencies.py`, `backend/core/vertex_gateway.py` và `specs/m2-agents-learning/{SPEC,HANDOFF,CHECKPOINTS}.md`. Tập trung 100% vào **P0 Core Flow** (Workspace Lessons + Quiz 4 câu, Exam Studio + tự gọi `record_exam_completion_journal`, Planner + Mastery EMA, Agent Orb SSE đọc `background_summary` + `get_user_journal_context_summary`; tạm hoãn Tab 6 & Tab 7). Bạn được khuyến khích tự do tối ưu hiệu suất nội bộ trong phạm vi M2, chạy pass test `MOCK_AI=true` trước khi mở PR."*

### Dành cho Member 4 (AI phụ trách M3 — Frontend Canvas UI)
> *"Bạn đóng vai kỹ sư AI phụ trách **Module M3 (`frontend/`)** trong repo này. Hãy đọc `AGENTS.md`, `.agents/rules/*`, `specs/00-shared-contracts.md` (v2.1), `specs/01-execution-plan-and-extensibility.md` và `specs/m3-frontend-canvas/{SPEC,HANDOFF,CHECKPOINTS}.md`. PR #1 và giao diện lõi v2.1 (6 màn hình chính, Đăng ký/Onboarding, Lịch CRUD+Google Sync, Auto Exam/Learning Journal, bỏ style tags) đã merge lên `main`. Hãy tập trung nối Live API (`NEXT_PUBLIC_USE_MOCK=false`) khi M1/M2 merge, tối ưu UX & hiệu suất trên Localhost, chạy `npm run typecheck && npm run lint && npm test && npm run build` trước khi mở PR."*

---

## 5. Quy trình Kiểm tra & Mở Pull Request (Bắt buộc)

```bash
# 1. Tạo nhánh theo module
git checkout main && git pull origin main
git checkout -b feat/m<1|2|3>-<ten-tinh-nang>

# 2. Trước khi mở PR, chạy kiểm tra tự động
python3 .agents/skills/contract-and-integration-check/scripts/check_guardrails.py --module <m0|m1|m2|m3>

# 3. Chạy test module (bắt buộc MOCK_AI=true = $0)
# Backend:  cd backend && MOCK_AI=true pytest tests/<core|knowledge|agents|learning> -v
# Frontend: cd frontend && npm run typecheck && npm test && npm run build
```
Sau đó cập nhật `specs/m<X>-.../HANDOFF.md` & `CHECKPOINTS.md`, push nhánh và mở PR theo `.github/pull_request_template.md` để **Lead (M0)** thẩm định 6 cổng (`coordinator-pr-review`) trước khi **Squash & Merge** vào `main`.
