# CHECKPOINTS.md — Bảng Trạng thái & Nhật ký Lỗi Toàn hệ thống

> Chỉ **M0 (Coordinator)** cập nhật file này sau khi duyệt PR hoặc tổng hợp checkpoint định kỳ. Chi tiết từng module nằm tại `specs/m<X>-*/CHECKPOINTS.md`.

---

## 1. Trạng thái Tổng quan các Module

| Module | Owner | Giai đoạn hiện tại | Trạng thái | PR gần nhất đã merge | Blocker hiện tại |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **M0 — Core Infra & Contracts** | Lead + Coordinator AI | Phase 2: Deploy-Ready Core + Multi-Key Failover + Demo Seed | `DONE_VERIFIED` | `main` | *(Hoàn tất 100%: 19 nhóm bảng, `UuidListType`, SSL Neon/Supabase, Backup Keys, Auto-Journal, starter `StudySchedule`)* |
| **M1 — Knowledge, RAG & GraphRAG** | Member 2 + AI | Phase 2: CP1–CP4 Merged (`0ec5801`); CP5 Exam DNA deferred | `DONE_VERIFIED` | `feat/m1-cp1-upload` | CP1–CP4 (Upload, PDF Ingestion, Hybrid RRF RAG, Knowledge Graph) đã merge & pass full 64/64 Backend tests; tạm hoãn CP5 Exam DNA để chốt Demo |
| **M2 — Agents, Exam Studio & Learning** | Member 3 + AI + M0 | Phase 2: Complete Core Demo Backend (50/50 pytest PASS) | `DONE_VERIFIED` | PR #5 (`b030763`) + Demo Completion | Hoàn tất đủ luồng Demo: Exam Studio, Auto-Journal, Dual-Channel SSE, Priority Planner, Workspace 3-in-1 Cached Lessons + 4Q Quiz, HITL Proposals, 1-Shot Mermaid Repair |
| **M3 — Frontend Canvas UI** | Member 4 + AI | Phase 2: Merged Live Polling + Chart + Batch UI | `DONE_VERIFIED` | PR #4 (`228d153`) | 26/26 Vitest pass + Static Export sẵn sàng Cloudflare Pages |

### Quy ước Trạng thái
- `WAITING_M0` / `BLOCKED`: Đang đợi dependency hoặc gặp lỗi chặn.
- `READY_FOR_IMPL` / `READY_WITH_MOCK`: Đủ điều kiện bắt đầu thiết kế & code.
- `IN_PROGRESS`: Đang triển khai trên nhánh `feat/m<X>-*`.
- `IN_REVIEW`: Đã mở PR, đang chờ M0 review.
- `DONE_VERIFIED`: Đã merge vào `main` và pass kiểm thử tích hợp.

---

## 2. Theo dõi Ngân sách \$5.00 USD / Thành viên (DevFest Credits — FinOps Tracker)

> **Quy tắc phân bổ:** Mỗi thành viên có **\$5.00 USD** trên GCP Project cá nhân để dev/test live độc lập (`BUDGET_SOFT_CAP_USD=3.50`, `BUDGET_HARD_CAP_USD=4.50`). Bảng dưới theo dõi **GCP Project Demo chính thức của nhóm (\$5.00)**:

| Hạng mục (Demo Project) | Hạn mức dự kiến | Đã tiêu thụ | Ghi chú |
| :--- | :---: | :---: | :--- |
| Dev & Unit Tests (`MOCK_AI=true`) | \$0.00 | \$0.00 | Bắt buộc dùng Mock trong CI/unit test |
| M1 Ingest & Exam DNA (Live Demo Seed) | \$0.50 | \$0.00 | Chỉ chạy với bộ 2–3 môn mẫu (SHA-256 dedup) |
| M2 Agents, Socratic & Content Gen (Live Test) | \$2.00 | \$0.00 | Tự động chuyển `flash-lite` ở mốc \$3.50 |
| Integration Smoke Test + Golden Eval | \$1.00 | \$0.00 | Chạy trước demo chính thức |
| Quỹ Dự phòng Demo (Bất khả xâm phạm) | \$1.50 | \$0.00 | Khóa cứng ở mốc \$4.50 (`BUDGET_EXCEEDED`) |
| **TỔNG CỘNG (Demo Project)** | **\$5.00** | **\$0.00** | **Cloudflare Pages + Cloud Run + Neon/Supabase = \$0 phí cố định** |

---

## 3. Nhật ký Lỗi & Rủi ro Liên Module (Cross-Module Issue Log)

| ID | Ngày | Module liên quan | Mô tả Lỗi / Rủi ro | Trạng thái | Cách xử lý / Ghi chú |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `ISS-000` | 2026-12-04 | Toàn bộ | Rủi ro 4 AI sửa lệch schema JSON/SSE nếu không khóa contract trước | `MITIGATED` | Đã khóa `specs/00-shared-contracts.md` v2 + skill `contract-and-integration-check` |
| `ISS-001` | 2026-12-05 | M0, M1, M2, M3 | Lệch `snake_case` (FastAPI) vs `camelCase` (Next.js) & thiếu bảng `concept_lessons`, `calendar_events`, `user_daily_activity`, folder auto-classify | `MITIGATED` | Đã nâng cấp Contract v2 (18 nhóm bảng), cài `CamelModel` tại `backend/core/schemas.py` và đồng bộ ORM/Alembic |
| `ISS-002` | 2026-12-05 | M1, M2 | Rủi ro tràn output token khi sinh đề 50 câu 1 lần hoặc upload folder quá lớn đốt \$5 | `MITIGATED` | Khóa cứng: Exam batch <= 15 câu/lượt + DB cache `concept_lessons` + Folder upload <= 10 files/batch (<= 15MB/file) |
| `ISS-003` | 2026-12-05 | M0, M3 | Yêu cầu Deploy cơ bản (Cloudflare Pages + Cloud Shell/Cloud Run) dễ dính lỗi CORS, buffer SSE, hoặc mất file khi Cloud Run sleep | `MITIGATED` | Đã cấu hình `ALLOWED_ORIGINS` + regex `*.pages.dev`, `SSE_RESPONSE_HEADERS`, `StorageAdapterProtocol`, `backend/Dockerfile`, `output: "export"`; **bắt buộc test toàn vẹn Localhost trước khi deploy** |
| `ISS-004` | 2026-12-05 | M0, M1, M3 | Review PR #1 (M3) & PR #2 (M1) phát hiện lệch `files` vs `files[]`, partial reject batch, schema `GET /api/v1/health`, và cần `pymupdf` + `learning_journals` + Onboarding không dùng style tags | `RESOLVED` | Đã nâng cấp Contract **v2.1**, thêm Migration `0002`, thêm `pymupdf`+`Pillow`, cài xong Auth Register/Onboarding + Calendar CRUD/Sync + Exam/Learning Journals trên M0 |
| `ISS-005` | 2026-12-05 | M0, M1, M3 | PR #3 (M1) phát hiện: (1) Auto-Journal chọn sai lần thi trước do seed trùng `created_at` (`2.7 != 1.0`), (2) thiếu bảng ưu tiên lỗi khi cả batch bị từ chối (`STORAGE_ERROR`), (3) M3 chưa ánh xạ ngược `rejected[].index` sau khi lọc `>15 MiB` | `RESOLVED` | Đã sửa seed timestamps cách nhau rõ ràng + quy tắc tie-breaker chung `(created_at, id)` + monotonic timestamp trong `journal_service.py`; chốt bảng ưu tiên `503 STORAGE_ERROR > 503 UPSTREAM_AI_ERROR > 429 BUDGET_EXCEEDED > 422 VALIDATION_ERROR` & remapping `rejected[].index` ở `api-client.ts` |
