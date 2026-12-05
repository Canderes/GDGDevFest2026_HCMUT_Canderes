# CHECKPOINTS — M0: Core Infra & Coordinator

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M0-CP1` | Governance, `AGENTS.md`, `SPECS.md`, Rules, Skills, MCP | `DONE` | `f36cd5b` | Đã khớp toàn bộ scope 6 Core + 5 Breakthrough |
| `M0-CP2` | `docker-compose.yml` (`pgvector`) + Alembic **18 nhóm bảng** + Seed HCMUT | `DONE` | `feat/m0-core-scaffold` | Đã thêm HNSW (`vector(768)`) + GIN (`immutable_unaccent`) + SQLite dual test |
| `M0-CP3` | `VertexGateway` (Circuit Breaker + Fallback + \$5/người Ledger + `MOCK_AI`) | `DONE` | `feat/m0-core-scaffold` | Unit test pass: `MOCK_AI`, Circuit Breaker, no-400 fallback, \$3.50/\$4.50 caps |
| `M0-CP4` | Core FastAPI (`CamelModel`, Auth/Register/Onboarding, Profile, Courses, Calendar CRUD+Sync, Learning/Exam Journals, Health v2.1) + PyMuPDF/Pillow + Extensible Stubs + Deploy Kit | `DONE` | `feat/m0-contract-v2-1-core-flow` | Chốt PR #2 (M1), đồng bộ PR #1 (M3), pass toàn bộ unit/integration tests (`MOCK_AI=true`) |
| `M0-CP5` | PR Reviews (M2 PR #5 + M3 PR #4 đã merge; M1 `feat/m1-cp1-upload` vừa push) + Deploy Hardening (SSL Neon/Supabase + Backup Keys + MT1003 seed) | `IN_PROGRESS` | `main` | 46/46 Backend + 26/26 Frontend pass; còn review & merge nhánh M1 + Smoke Test Live |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| 2026-12-05 | `unaccent()` mặc định trong PostgreSQL không đánh dấu `IMMUTABLE` nên không dùng trực tiếp trong cột `GENERATED ALWAYS AS` | Hạn chế của PostgreSQL với dictionary `unaccent` | Tạo hàm wrapper `immutable_unaccent(text)` trong cả `docker/postgres/init.sql` và Alembic migration `0001_initial_schema.py` |
| 2026-12-05 | `test_exam_journal_crud_and_progress_delta` fail (`2.7 != 1.0`) trên Windows/SQLite do 2 dòng seed trùng `created_at` (báo từ M1 PR #3) | `seed_demo_data` chèn đồng thời 2 dòng `LearningJournal` cùng tick đồng hồ và truy vấn chỉ sort theo `created_at` không có tie-breaker | Đặt mốc `created_at` cách ngày trong `seed.py` + chuẩn hóa tie-breaker chung `(created_at, id)` trên cả `journal_service.py` & `main.py` + monotonic timestamp bump; bổ sung test tie-timestamp & cách ly course/user (`14/14 passed`) |
