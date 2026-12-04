# CHECKPOINTS.md — Bảng Trạng thái & Nhật ký Lỗi Toàn hệ thống

> Chỉ **M0 (Coordinator)** cập nhật file này sau khi duyệt PR hoặc tổng hợp checkpoint định kỳ. Chi tiết từng module nằm tại `specs/m<X>-*/CHECKPOINTS.md`.

---

## 1. Trạng thái Tổng quan các Module

| Module | Owner | Giai đoạn hiện tại | Trạng thái | PR gần nhất đã merge | Blocker hiện tại |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **M0 — Core Infra & Contracts** | Lead + Coordinator AI | Phase 0: Governance & Specs Ready | `READY_FOR_IMPL` | *(chưa có)* | Chưa khởi tạo scaffold `docker-compose.yml` + `backend/core/` |
| **M1 — Knowledge, RAG & GraphRAG** | Member 2 + AI | Phase 0: Spec Ready | `WAITING_M0` | *(chưa có)* | Đợi M0 merge DB migrations + `VertexGateway` |
| **M2 — Agents, Socratic & Learning** | Member 3 + AI | Phase 0: Spec Ready | `WAITING_M0` | *(chưa có)* | Đợi M0 merge `VertexGateway` + stub `KnowledgeService` |
| **M3 — Frontend Canvas UI** | Member 4 + AI | Phase 1: UI v3.1 Approved & Locked | `UI_LOCKED` | Prototype v3.1 | Chờ M0/M1/M2 hoàn thiện Backend để bật `NEXT_PUBLIC_USE_MOCK=false` |

### Quy ước Trạng thái
- `WAITING_M0` / `BLOCKED`: Đang đợi dependency hoặc gặp lỗi chặn.
- `READY_FOR_IMPL` / `READY_WITH_MOCK`: Đủ điều kiện bắt đầu thiết kế & code.
- `IN_PROGRESS`: Đang triển khai trên nhánh `feat/m<X>-*`.
- `IN_REVIEW`: Đã mở PR, đang chờ M0 review.
- `DONE_VERIFIED`: Đã merge vào `main` và pass kiểm thử tích hợp trên `localhost`.

---

## 2. Theo dõi Ngân sách \$5.00 USD Google Cloud Credits (FinOps Tracker)

| Hạng mục | Hạn mức dự kiến | Đã tiêu thụ | Ghi chú |
| :--- | :---: | :---: | :--- |
| Dev & Unit Tests (`MOCK_AI=true`) | \$0.00 | \$0.00 | Bắt buộc dùng Mock trong CI/unit test |
| M1 Ingest & Exam DNA (Live test) | \$0.50 | \$0.00 | Chỉ chạy với bộ 2–3 môn mẫu (SHA-256 dedup) |
| M2 Agents, Socratic & Content Gen (Live test) | \$2.00 | \$0.00 | Tự động chuyển `flash-lite` ở mốc \$3.50 |
| Integration Smoke Test + Golden Eval | \$1.00 | \$0.00 | Chạy trước demo chính thức |
| Quỹ Dự phòng Demo (Bất khả xâm phạm) | \$1.50 | \$0.00 | Khóa cứng các tác vụ nặng khi tổng >= \$4.20 |
| **TỔNG CỘNG** | **\$5.00** | **\$0.00** | **Ngưỡng cảnh báo GCP: \$1.00 / \$2.50 / \$4.00** |

---

## 3. Nhật ký Lỗi & Rủi ro Liên Module (Cross-Module Issue Log)

*(Ghi nhận mọi lỗi tích hợp, sai lệch contract, bug môi trường Docker/localhost và cách khắc phục để cả 4 AI không lặp lại cùng một lỗi)*

| ID | Ngày | Module liên quan | Mô tả Lỗi / Rủi ro | Trạng thái | Cách xử lý / Ghi chú |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `ISS-000` | 2026-12-04 | Toàn bộ | Rủi ro 4 AI sửa lệch schema JSON/SSE nếu không khóa contract trước | `MITIGATED` | Đã khóa `specs/00-shared-contracts.md` v2 + skill `contract-and-integration-check` |
| `ISS-001` | 2026-12-05 | M0, M1, M2, M3 | Lệch `snake_case` (FastAPI) vs `camelCase` (Next.js) & thiếu bảng `concept_lessons`, `calendar_events`, `user_daily_activity`, folder auto-classify | `MITIGATED` | Đã nâng cấp Contract v2 (18 bảng), thêm `CamelModel` cho M0 và đồng bộ đủ 4 module SPEC |
| `ISS-002` | 2026-12-05 | M1, M2 | Rủi ro tràn output token khi sinh đề 50 câu 1 lần hoặc upload folder quá lớn đốt \$5 | `MITIGATED` | Khóa cứng: Exam batch <= 15 câu/lượt + DB cache `concept_lessons` + Folder upload <= 10 files/batch (<= 15MB/file) |
