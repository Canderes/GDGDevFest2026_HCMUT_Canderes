# CHECKPOINTS — M2: Agents, Socratic & Learning Engine

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M2-CP1` | FSRS-6 + Mastery Heatmap EMA + Priority Planner (\$0 AI) | `IN_REVIEW` (một phần) | `feat/m2-mock-exam-chat` | **Xong:** Mastery EMA + màu heatmap (`mastery_service.py`). **Chưa làm:** FSRS-6, Priority Planner |
| `M2-CP2` | Flashcards & Mock Exam Generator (`response_schema`) + Auto Grading | `IN_REVIEW` (một phần) | `feat/m2-mock-exam-chat` | **Xong:** Mock Exam generate/list/submit + Mastery + **Auto Exam Journal v2.1**. Flashcards chuyển P2 (hoãn) |
| `M2-CP3` | Socratic Snap & Verify (Multimodal + `code_execution` + 3-tier hints) | `DEFERRED (P2)` | — | Theo Contract v2.1 |
| `M2-CP4` | Bounded ReAct Agent (`MAX_STEPS=4`) + Typed SSE + 6 Tools + HITL | `IN_REVIEW` (bản rút gọn) | `feat/m2-mock-exam-chat` | **Xong:** `chat/stream` Typed SSE với 3 tool chạy xác định (RAG, highlight graph, Mermaid) + 1 lệnh gọi AI/tin nhắn. **Chưa làm:** vòng ReAct do LLM chọn tool, HITL proposals |
| `M2-CP5` | Mermaid Repair Endpoint + Integration Tests với M1 (`MOCK_AI=true`) | `TODO` | — | Test tích hợp hiện chạy với `StubKnowledgeService` |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| 2026-12-05 | Đề 20 câu chỉ ra 14 câu (test `test_live_path_batches_validates_and_shuffles`) | Cắt `[:batch_size]` **trước** khi lọc câu lỗi → câu lỗi chiếm chỗ câu hợp lệ | Lọc trước rồi mới lấy đủ `batch_size`; cho phép tối đa **1** lệnh gọi bù (top-up), có test giới hạn số lần gọi |
| 2026-12-05 | `MOCK_AI=true` trả `questions=[]` cho schema lồng nhau | `_build_mock_schema_payload` của M0 tạo list rỗng | Khi mock + không có câu hợp lệ → sinh câu mẫu xác định từ concept nodes (chỉ ở chế độ mock; live thì báo `UPSTREAM_AI_ERROR`) |
| 2026-12-05 | Rủi ro câu trả lời chat bị cắt/rỗng trên `gemini-2.5-flash` | Token thinking tính vào `max_output_tokens`; gateway chỉ tắt thinking cho tier `lite` | Chat dùng tier `lite` (1024 token dành hết cho câu trả lời); câu trả lời rỗng → phát event `error` thân thiện |
| 2026-12-05 | Ghi `user_concept_mastery` lỗi khóa ngoại trên PostgreSQL với môn chưa có concept node (MT1003) | `StubKnowledgeService` trả id node giả (`uuid5`) khi DB chưa có node | Bắt `IntegrityError`, rollback riêng phần mastery, vẫn chấm điểm bình thường (`masteryUpdates: []`). Đã chạy thử trên PostgreSQL 16 + pgvector |
| 2026-12-05 | `MissingGreenlet` tiềm ẩn khi đọc `exam.id` sau rollback | Thuộc tính ORM hết hạn sau commit/rollback, async không lazy-load được | Lấy `exam_id_str` trước mọi commit |
| 2026-12-05 | `check_guardrails.py --module m2` báo 49 "SCOPE VIOLATION" ở file M0/M3 | So sánh với nhánh `main` local đã cũ, nên các thay đổi vừa merge từ main bị tính là của M2 | Cập nhật `main` local (`git switch main && git pull`) trước khi chạy guardrails |
