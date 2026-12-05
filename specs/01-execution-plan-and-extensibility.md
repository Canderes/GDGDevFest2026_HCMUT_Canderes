# 01. Kế hoạch Triển khai & Nguyên tắc Mở rộng Hiệu suất cho 4 Agents (v2.1)

> **Owner:** M0 (Lead Architect). Tài liệu này định hướng trực tiếp cho **M1, M2, M3 Agents** bắt đầu triển khai song song trên nền `main`, bảo đảm tập trung 100% vào **P0 Core Flow**, vận hành **Nhật ký Học tập Tự động (Auto-Journal)**, và **trao quyền mở rộng/tối ưu logic nội bộ** để đạt hiệu suất cao nhất.

---

## 1. Quyền Mở rộng & Tối ưu Hiệu suất (Open Logic & Performance Freedom)

Các Agent M1, M2, M3 **KHÔNG bị bó cứng vào cách cài đặt máy móc** — được **chủ động phát triển, tách file, nâng cấp thuật toán và tối ưu hiệu suất** bên trong thư mục sở hữu của mình:

| Được khuyến khích tự do tối ưu (Inside Module Scope) | Ràng buộc bất biến (Must Preserve) |
| :--- | :--- |
| - **M1:** Streaming chunked upload, batch embedding thông minh, caching query/graph cục bộ, tối ưu SQL CTE Hybrid RRF (`pgvector` HNSW + `unaccent` GIN), heuristic phân loại nhanh hơn, tinh chỉnh graph deduplication & Exam DNA scoring.<br>- **M2:** Song song hóa sinh đề batch (`<= 15` câu/lượt với semaphore), tối ưu context sliding window, prompt engineering gọn token hơn, tự bổ sung tool read-only hỗ trợ học tập, cải tiến thuật toán ưu tiên & tự động hóa phân tích lỗi sai vào Auto-Journal.<br>- **M3:** Optimistic UI updates, prefetch/caching giữa các tab, UX biểu đồ tiến độ Exam Journal & thao tác kéo-thả lịch mượt hơn, code-splitting giảm bundle Cloudflare Pages. | 1. **Giữ đúng Contract v2.1** (`specs/00-shared-contracts.md` — URL, JSON `camelCase`, Typed SSE, error envelope).<br>2. **100% Google AI Models** qua `backend/core/vertex_gateway.py` (không khởi tạo `genai.Client()` trực tiếp, bảo vệ \$5/người).<br>3. **Exclusive Write Scope:** chỉ sửa file trong phạm vi module được giao.<br>4. **Mọi PR pass test với `MOCK_AI=true` (`\$0`)** + cập nhật `HANDOFF.md` & `CHECKPOINTS.md`. |

---

## 2. Cơ chế Nhật ký Học tập Tự động (Zero-Manual Auto-Journal)

> **Nguyên tắc sản phẩm:** Sinh viên **KHÔNG phải tự gõ nhật ký thủ công**. Toàn bộ `learning_journals` được hệ thống **tự động ghi nhận (`\$0` AI xác định)** từ dữ liệu học thật, sau đó nuôi ngược làm ngữ cảnh cho AI hiểu người dùng (thay thế hoàn toàn style tags cứng):

| Sự kiện học tập | Module kích hoạt | Hàm dùng chung của M0 (`backend/core/journal_service.py`) | Kết quả tự động |
| :--- | :---: | :--- | :--- |
| Đăng ký ban đầu / Onboarding | **M0** | `record_onboarding_journal(...)` | Tạo mốc `onboarding_baseline` từ chuyên ngành, năm học, GPA, `backgroundSummary` |
| Nộp bài thi Exam Studio | **M2** *(+ M3 mock)* | `record_exam_completion_journal(...)` | Tự tính `scoreDelta` so với lần trước, gom `mistake_tags` từ các câu sai, tạo mốc `exam_reflection` |
| Vượt qua Quiz 4 câu Workspace | **M2** | `record_study_milestone_journal(..., entry_type="study_reflection")` | Ghi nhận concept đã nắm / còn sai, cập nhật Mastery |
| Hoàn thành Task Kế hoạch | **M2** *(+ M3)* | `record_study_milestone_journal(..., entry_type="milestone")` | Ghi nhận hoàn tất phiên học theo lộ trình môn |
| Agent Chat / Sinh bài giảng | **M2** | `get_user_journal_context_summary(session, user_id, course_id)` | Rút gọn lịch sử tiến bộ `< 600` ký tự đưa vào system context của LLM |

---

## 3. Lộ trình Triển khai Song song Theo Nhịp (Wave Plan)

### Nhịp 1 — Khởi chạy P0 Core Flow Song song (Localhost Docker Postgres)

- **M1 (`feat/m1-knowledge-ingestion` → `feat/m1-rag-graph-dna`):**
  1. **CP1 (Đã mở khóa, có sẵn `pymupdf` & `Pillow`):** Upload lẻ (`file`) & batch (`files`, `doc_type=auto`), giới hạn `10` file / `15 MiB` / `80` trang, partial reject `{items, rejected[{index, filename, code, reason}]}`, SHA-256 dedup.
  2. **CP2:** Async State Machine (`UPLOADED → PARSING_PAGES → EMBEDDING_CHUNKS → EXTRACTING_GRAPH → READY`) + Contextual Chunking + Batch `embed_texts(768d)` + `retry`.
  3. **CP3:** SQL Hybrid Search RRF ($k=60$, `pgvector` + `immutable_unaccent` GIN), Graph Extraction + `WITH RECURSIVE` chống chu trình, **Exam DNA Analyzer**, và export đầy đủ `KnowledgeService` (`backend/modules/knowledge/service.py`) khớp `KnowledgeServiceProtocol`.

- **M2 (`feat/m2-core-learning-engine` → `feat/m2-agent-sse`):**
  *(Bắt đầu NGAY với `Depends(get_knowledge_service)` — tự dùng `StubKnowledgeService` trước khi M1 merge!)*
  1. **P0-1 (Thuật toán xác định `\$0` AI):** Mastery EMA + màu Heatmap, Auto-Plan Priority + Prerequisite ordering, CRUD `study_schedules` (tự gọi `record_study_milestone_journal` khi `status=DONE`).
  2. **P0-2 (Workspace Lessons & Quiz 4 câu):** Sinh bài giảng 3-in-1 lazy từng concept (cache vĩnh viễn trong `concept_lessons`), chấm 4 câu đóng sách (`\$0` AI) + tự gọi `record_study_milestone_journal`.
  3. **P0-3 (Exam Studio GK/CK + Auto Exam Journal):** Sinh đề batch `<= 15` câu/lượt (`flash-lite`), chấm xác định tại `/mock-exams/{id}/submit` + tự gọi `record_exam_completion_journal` trả kèm `scoreDelta`.
  4. **P0-4 (Bounded ReAct Agent Orb + Dual-Channel SSE + Mermaid Repair):** `MAX_TOOL_ITERATIONS=4`, giữ `thought_signature`, đọc `background_summary` + `get_user_journal_context_summary(...)`, HITL idempotent `PROPOSE_SCHEDULE`, và `POST /api/v1/mermaid/repair`.
  5. *(P2 Deferred — chỉ làm sau khi P0 xong)*: FSRS-6 Flashcards/Badges (Tab 6) & Socratic Snap ảnh (Tab 7).

- **M3 (`feat/m3-live-integration-polish`):**
  *(UI v2.1 6 màn hình lõi, Đăng ký/Onboarding, Lịch CRUD+Google Sync, Auto Exam/Learning Journal và 22/22 unit tests đã có trên `main`!)*
  1. Hoàn thiện nối Live API (`NEXT_PUBLIC_USE_MOCK=false`) cho toàn bộ 6 màn hình lõi khi M1 & M2 merge từng PR.
  2. Bổ sung UI polling trạng thái Ingestion (`UPLOADED → READY`) + hiển thị chi tiết `rejected[]` khi upload folder có file vượt ngưỡng.
  3. Tối ưu trải nghiệm biểu đồ tiến độ Exam Journal, thao tác sửa/xóa sự kiện lịch, và kiểm chứng E2E không có lỗi console.

### Nhịp 2 — Kiểm tra Toàn vẹn Localhost (Bắt buộc trước khi Deploy)
1. Bật `docker compose up -d postgres` → chạy `alembic upgrade head` (`0001` + `0002`) → `python3 -m db.seed`.
2. Chạy Backend `:8000` & Frontend `:3000` với `NEXT_PUBLIC_USE_MOCK=false`:
   - Vòng 1 (`MOCK_AI=true`, `\$0`): Test trọn vẹn 6 màn hình lõi end-to-end (Đăng ký → Tạo lịch → Upload folder → Xem Graph/Exam DNA → Học Workspace + Quiz 4 câu → Làm đề + xem Auto Exam Journal tăng điểm → Chat Agent Orb SSE).
   - Vòng 2 (`MOCK_AI=false`, dự toán `<= \$0.30`): Chạy `.agents/skills/sota-eval-and-smoke-test/SKILL.md` xác minh chất lượng AI thật & `token_usage_logs`.

### Nhịp 3 — Deploy Cơ bản (Chỉ thực hiện sau khi Nhịp 2 PASS 100%)
- Làm theo [deploy/CLOUD_SHELL_DEPLOY.md](../deploy/CLOUD_SHELL_DEPLOY.md): Neon/Supabase Free (`pgvector`) + Google Cloud Run (từ Cloud Shell) + Cloudflare Pages (`frontend/out/`).
