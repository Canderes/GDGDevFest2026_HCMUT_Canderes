# Canderes StudyOS — Personal Second Brain cho Sinh viên Việt Nam

> **GDG DevFest 2026 HCMUT — Team Canderes (4 Thành viên + 4 AI Agents)**
> Kiến trúc **100% Google AI Models** • **Localhost First (`docker-compose`)** • **Ngân sách \$5 USD Google Cloud Credits**

---

## 1. Kiến trúc Dự án & Bản đồ Điều hướng

| Tài liệu | Mục đích |
| :--- | :--- |
| [AGENTS.md](./AGENTS.md) | **Luật gốc** — Phân vai 4 module (`M0`–`M3`), ranh giới file độc quyền, quy trình 5 bước & luật Review PR |
| [SPECS.md](./SPECS.md) | **Bản đồ liên kết trung tâm** tới mọi Spec, Contract, Handoff, Checkpoint, Rules & Skills |
| [specs/00-shared-contracts.md](./specs/00-shared-contracts.md) | **Single Source of Truth (v2)** — 18 bảng PostgreSQL (`pgvector`), JSON `camelCase`, REST API & Typed SSE |
| [CHECKPOINTS.md](./CHECKPOINTS.md) | Bảng trạng thái toàn dự án, FinOps \$5 Tracker & Nhật ký lỗi liên module |
| [docs/README.md](./docs/README.md) | Kho 12 tài liệu nghiên cứu Vertex AI API, Phạm vi sản phẩm & Kỹ thuật SOTA |

---

## 2. Phân công Vai trò cho Team 4 Người

| Thành viên | Module | Phạm vi sở hữu (Exclusive Write Scope) | Nhánh Git | Trạng thái hiện tại |
| :--- | :--- | :--- | :--- | :--- |
| **Lead (M0)** | Core Infra & Coordinator | `docker-compose.yml`, `backend/core/`, `backend/db/`, `backend/main.py`, `specs/00-shared-contracts.md`, `.agents/`, `AGENTS.md`, `SPECS.md`, `CHECKPOINTS.md` | `feat/m0-*` | Sẵn sàng dựng Core Infra + Review PR |
| **Member 2 (M1)** | Knowledge, Hybrid RAG & Exam DNA | `backend/modules/knowledge/`, `backend/tests/knowledge/`, `specs/m1-knowledge-rag/` | `feat/m1-*` | Chờ M0 merge Core Scaffold (`M0-CP2/3`) |
| **Member 3 (M2)** | Agents, Lessons, Exam Studio, FSRS-6 & QnA | `backend/modules/agents/`, `backend/modules/learning/`, `backend/tests/agents/`, `backend/tests/learning/`, `specs/m2-agents-learning/` | `feat/m2-*` | Chờ M0 merge Core Scaffold (`M0-CP2/3`) |
| **Member 4 (M3)** | Frontend Second Brain OS (Next.js) | `frontend/`, `specs/m3-frontend-canvas/` | `feat/m3-*` | **Prototype v3.1 đã chốt UI** — sẵn sàng rẽ nhánh hoàn thiện & nối API |

---

## 3. Hướng dẫn Triển khai Nhanh cho Từng Thành viên (Onboarding trong 5 phút)

### Bước 1: Clone repo & Mở đúng thư mục gốc
```bash
git clone https://github.com/TranDinhQuy0801/GDGDevFest2026_HCMUT_Canderes.git
cd GDGDevFest2026_HCMUT_Canderes
```
> **QUAN TRỌNG:** Mở IDE (Antigravity / Cursor / VS Code) ở **đúng thư mục gốc `GDGDevFest2026_HCMUT_Canderes`** (KHÔNG mở thư mục con `docs/` hay `frontend/`) để AI Agent tự động nạp `AGENTS.md`, `.agents/rules/` và `.agents/skills/`.

### Bước 2: Chạy thử Frontend Prototype đã chốt UI (`\$0` token)
```bash
cd frontend
cp .env.example .env.local
npm install
npm run typecheck && npm test
npm run dev
```
Mở **`http://localhost:3000`** để xem trọn bộ 8 màn hình (Login → Tổng quan & Lịch lớn → Lịch & Kế hoạch → Workspace + Pop-up Quiz → Set Đề Thi + Navigator → Database Graph + Tải Folder → Active Recall & Huy hiệu → QnA kiểu Gemini).

### Bước 3: (Khuyến nghị) Bật MCP Servers cho AI Agent
Xem hướng dẫn tại [.agents/mcp-and-plugins.md](./.agents/mcp-and-plugins.md) và dùng file mẫu [.agents/mcp_config.example.json](./.agents/mcp_config.example.json) (GitHub MCP, PostgreSQL Localhost MCP, Context7 Docs MCP, Playwright MCP). **Tuyệt đối không commit PAT/token thật vào Git.**

### Bước 4: Tạo nhánh làm việc theo đúng Module
```bash
git checkout main
git pull origin main
# Ví dụ Member 2 (M1):
git checkout -b feat/m1-knowledge-ingestion
# Ví dụ Member 3 (M2):
git checkout -b feat/m2-learning-engine
# Ví dụ Member 4 (M3):
git checkout -b feat/m3-api-integration
```

---

## 4. Prompt Khởi động Chuẩn cho AI của Từng Thành viên (Copy & Paste)

Khi bắt đầu phiên làm việc mới, mỗi thành viên chỉ cần dán đúng prompt vai trò của mình cho AI Agent:

### Dành cho Member 2 (AI phụ trách M1 — Knowledge, RAG & Exam DNA)
> *"Bạn đóng vai kỹ sư AI phụ trách **Module M1** trong repo này. Hãy đọc `AGENTS.md`, `.agents/rules/*`, `specs/00-shared-contracts.md` (v2) và `specs/m1-knowledge-rag/{SPEC,HANDOFF,CHECKPOINTS}.md`. Bắt buộc tuân thủ quy trình 5 bước (chạy skill `module-design-and-plan` lập Design Report trước khi sửa code, chỉ sửa file trong scope M1, chạy `contract-and-integration-check` với `MOCK_AI=true` và `pr-handoff-and-checkpoint` trước khi mở PR)."*

### Dành cho Member 3 (AI phụ trách M2 — Agents, Lessons, Exam Studio & Learning)
> *"Bạn đóng vai kỹ sư AI phụ trách **Module M2** trong repo này. Hãy đọc `AGENTS.md`, `.agents/rules/*`, `specs/00-shared-contracts.md` (v2) và `specs/m2-agents-learning/{SPEC,HANDOFF,CHECKPOINTS}.md`. Bắt buộc chạy skill `module-design-and-plan` lập Design Report trước khi code, gọi AI 100% qua `VertexGateway` và gọi M1 chỉ qua `KnowledgeService`, chạy test pass với `MOCK_AI=true` trước khi mở PR."*

### Dành cho Member 4 (AI phụ trách M3 — Frontend Canvas UI)
> *"Bạn đóng vai kỹ sư AI phụ trách **Module M3 (`frontend/`)** trong repo này. Hãy đọc `AGENTS.md`, `.agents/rules/*`, `specs/00-shared-contracts.md` (v2) và `specs/m3-frontend-canvas/{SPEC,HANDOFF,CHECKPOINTS}.md`. Giao diện Prototype v3.1 đã được team chốt; giữ nguyên cấu trúc module và hợp đồng `src/contracts/`, chạy `npm run typecheck && npm test` + `check_guardrails.py --module m3` trước khi mở PR."*

---

## 5. Quy trình Kiểm tra & Mở Pull Request (Bắt buộc)

Trước khi mở PR vào `main`, mọi thành viên chạy đủ 2 lệnh sau tại thư mục gốc:
```bash
# 1. Kiểm tra tự động phạm vi file, 100% Google AI, chống lộ secret & cập nhật Handoff
python3 .agents/skills/contract-and-integration-check/scripts/check_guardrails.py --module <m0|m1|m2|m3>

# 2. Chạy test module (bắt buộc MOCK_AI=true để tốn $0)
# Backend (M0/M1/M2): MOCK_AI=true pytest backend/tests/<module> -v
# Frontend (M3):      cd frontend && npm run typecheck && npm test
```
Sau đó cập nhật `specs/m<X>-.../HANDOFF.md` & `CHECKPOINTS.md`, push nhánh và mở PR theo mẫu `.github/pull_request_template.md` để **Lead (M0)** thẩm định 6 cổng (`coordinator-pr-review`) trước khi **Squash & Merge** vào `main`.

---

## 6. Checklist Thiết lập GitHub cho Lead (M0) — Làm 1 lần sau khi Push

Trên GitHub Repository → **Settings → Branches → Add branch protection rule** cho nhánh `main`:
1. Bật **Require a pull request before merging** (Require approvals: `1`).
2. Bật **Require conversation resolution before merging**.
3. Khuyến nghị tắt **Allow force pushes** & **Allow deletions** trên `main`.
4. Mời 3 thành viên còn lại vào Repo (Settings → Collaborators) với quyền **Write**.
