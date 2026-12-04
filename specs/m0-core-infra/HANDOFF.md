# HANDOFF — M0: Core Infra & Coordinator

> Cập nhật file này ở cuối mỗi phiên làm việc và trước khi mở PR để phiên AI tiếp theo (hoặc đồng đội) tiếp quản liền mạch không mất ngữ cảnh.

- **Module:** `M0 — Core Infra & Coordinator`
- **Cập nhật lần cuối:** 2026-12-04
- **Nhánh Git đang làm:** `main` (chuẩn bị rẽ `feat/m0-core-scaffold`)
- **Trạng thái hiện tại:** `READY_FOR_IMPL`

## 1. Đã hoàn thành
- Khởi tạo toàn bộ khung quản trị phân cấp: `AGENTS.md`, `GEMINI.md`, `SPECS.md`, `CHECKPOINTS.md`, `.github/pull_request_template.md`.
- Khóa phiên bản đầu tiên của `specs/00-shared-contracts.md` và toàn bộ 4 module specs (`m0`–`m3`).
- Thiết lập đầy đủ Workspace Rules (`.agents/rules/`), Skills (`.agents/skills/`) và hướng dẫn MCP/Plugins.

## 2. Việc cần làm tiếp theo (Ưu tiên số 1 để mở khóa M1 & M2)
1. Tạo `docker-compose.yml` (PostgreSQL 16 + `pgvector` + `unaccent`) và `.env.example`.
2. Khởi tạo `backend/` (FastAPI + Alembic migrations cho 15 bảng chuẩn + seed `demo_user`).
3. Triển khai `backend/core/vertex_gateway.py` (Circuit Breaker, Fallback Chain, \$5 FinOps Guard, `MOCK_AI=true`).
4. Triển khai stub interface `backend/modules/knowledge/service.py` (chỉ chữ ký chuẩn nếu M2 cần chạy trước M1) và `GET /api/v1/health`, `/profile`, `/courses`.

## 3. Lưu ý kỹ thuật & Quyết định kiến trúc
- Mọi module phụ thuộc vào `VertexGateway` và DB migrations của M0 → cần hoàn tất và merge PR `feat/m0-core-scaffold` đầu tiên.
- Không bật bất kỳ dịch vụ tính phí cố định nào trên GCP.

## 4. Contract Change Requests (Đang chờ xử lý)
- *(Không có)*
