# CHECKPOINTS — M0: Core Infra & Coordinator

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M0-CP1` | Governance, `AGENTS.md`, `SPECS.md`, Rules, Skills, MCP | `DONE` | `f36cd5b` | Đã khớp toàn bộ scope 6 Core + 5 Breakthrough |
| `M0-CP2` | `docker-compose.yml` (`pgvector`) + Alembic **18 nhóm bảng** + Seed HCMUT | `DONE` | `feat/m0-core-scaffold` | Đã thêm HNSW (`vector(768)`) + GIN (`immutable_unaccent`) + SQLite dual test |
| `M0-CP3` | `VertexGateway` (Circuit Breaker + Fallback + \$5/người Ledger + `MOCK_AI`) | `DONE` | `feat/m0-core-scaffold` | Unit test pass: `MOCK_AI`, Circuit Breaker, no-400 fallback, \$3.50/\$4.50 caps |
| `M0-CP4` | Core FastAPI (`CamelModel`, Auth/Register/Onboarding, Profile, Courses, Calendar CRUD+Sync, Learning/Exam Journals, Health v2.1) + PyMuPDF/Pillow + Extensible Stubs + Deploy Kit | `DONE` | `feat/m0-contract-v2-1-core-flow` | Chốt PR #2 (M1), đồng bộ PR #1 (M3), pass toàn bộ unit/integration tests (`MOCK_AI=true`) |
| `M0-CP5` | PR Reviews (M1/M2/M3) + **Kiểm tra toàn vẹn Localhost E2E** → rồi mới Deploy Cloud Run / Cloudflare Pages | `IN_PROGRESS` | — | Đã review PR #1 (M3) & PR #2 (M1); kiểm chứng Localhost 100% trước khi deploy |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| 2026-12-05 | `unaccent()` mặc định trong PostgreSQL không đánh dấu `IMMUTABLE` nên không dùng trực tiếp trong cột `GENERATED ALWAYS AS` | Hạn chế của PostgreSQL với dictionary `unaccent` | Tạo hàm wrapper `immutable_unaccent(text)` trong cả `docker/postgres/init.sql` và Alembic migration `0001_initial_schema.py` |
| 2026-12-05 | Cần chạy unit test `pytest` nhanh trên CI / máy chưa bật Docker Postgres | Các kiểu Postgres (`JSONB`, `ARRAY`, `TSVECTOR`, `Vector`) không tồn tại trên SQLite | Dùng `.with_variant(JSON()/Text(), "sqlite")` trong `backend/db/models.py` — giữ 100% native PostgreSQL DDL ở Alembic nhưng chạy test SQLite async trong <1 giây |
