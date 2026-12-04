# CHECKPOINTS — M0: Core Infra & Coordinator

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M0-CP1` | Governance, `AGENTS.md`, `SPECS.md`, Rules, Skills, MCP | `DONE` | Initial setup | Đã khớp toàn bộ scope 6 Core + 5 Breakthrough |
| `M0-CP2` | `docker-compose.yml` (`pgvector`) + Alembic 15 bảng + Seed | `TODO` | — | Ưu tiên cao nhất để mở khóa M1 & M2 |
| `M0-CP3` | `VertexGateway` (Circuit Breaker + Fallback + \$5 Ledger + `MOCK_AI`) | `TODO` | — | Kèm unit test bắt buộc |
| `M0-CP4` | Core FastAPI routes (`/health`, `/profile`, `/courses`) + Mount M1/M2 | `TODO` | — | Test tích hợp trên `localhost:8000` |
| `M0-CP5` | PR Reviews & Integration Smoke Test + Golden Eval | `TODO` | — | Chạy trước ngày demo |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| *(chưa phát sinh)* | — | — | — |
