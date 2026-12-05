# HANDOFF — M2: AI Agents, Socratic Engine, Content Gen, FSRS-6 & Planner

- **Module:** `M2 — Agents, Socratic & Learning Engine`
- **Owner:** Member 3 + AI
- **Cập nhật lần cuối:** 2026-12-05 (khoảng 12:50 GMT+7) — đã merge `main` (Contract v2.1)
- **Nhánh Git đang làm:** `feat/m2-mock-exam-chat`
- **Trạng thái hiện tại:** `IN_REVIEW` — phạm vi rút gọn cho demo 14:00 ngày 05/12

## 1. Đã hoàn thành

### Endpoint (tự mount qua `backend/main.py`, không sửa file M0)
| Endpoint | File | AI | Ghi chú |
| :--- | :--- | :---: | :--- |
| `GET /api/v1/courses/{course_id}/mock-exams?period=` | `modules/learning/router.py` | 0 | Tối đa 20 đề mới nhất của chính user |
| `POST /api/v1/courses/{course_id}/mock-exams/generate` | `modules/learning/exam_service.py` | `lite` | Lô ≤ 15 câu/lần gọi, tối đa 1 lần gọi bù; `max_output_tokens = min(8192, 450·n + 512)` |
| `POST /api/v1/mock-exams/{exam_id}/submit` | `modules/learning/exam_service.py` | 0 | Chấm xác định → **Auto Exam Journal** (`record_exam_completion_journal`, kèm `scoreDelta`) → Mastery EMA (`alpha = 0.35`). Nhận thêm `reflectionNote?`, `confidenceLevel? (1–5)`, `mistakeTags?` (v2.1). Nộp lại lần 2 trả `alreadySubmitted: true`, không ghi journal/mastery lần nữa |
| `POST /api/v1/courses/{course_id}/chat/stream` | `modules/agents/chat_service.py` | `lite` | Typed SSE đúng union `AgentStreamEvent`; 1 lệnh gọi AI/tin nhắn; ngữ cảnh cá nhân = `backgroundSummary` + `get_user_journal_context_summary` (v2.1, không dùng style tags) |

### Chi tiết kỹ thuật
- **Hình dạng JSON khớp `frontend/src/contracts/api.ts`** (nhánh `feat/m3-contract-v2-sync`): `MockExam`, `MockQuestion` (`conceptNodeId`, `conceptLabel`, `difficulty: Remember|Understand|Apply`, `options` 4 phương án, `correctIndex`, `explanation`, `citation`), `SubmitMockExamResponse`. `score` theo thang **0–100** như mock-service. Response submit có thêm `alreadySubmitted` và `masteryUpdates[]` (Zod bỏ qua trường thừa).
- **Sinh đề:** đọc graph, Exam DNA, RAG **chỉ qua `KnowledgeService`**. Chọn khái niệm theo chế độ: `weak_focus` → mastery thấp trước, `sample_match`/`followSampleExam` → `exam_weight` cao trước. Mọi câu do Gemini trả về đều được kiểm tra: đủ 2–4 phương án, không trùng phương án, `correct_index` hợp lệ, bỏ tiền tố "A.", xáo trộn thứ tự phương án, gắn vào concept node có thật. Đoạn tài liệu bọc trong `<untrusted_document>`.
- **Chat stream:** thứ tự event `status → tool_start/tool_result (search_course_rag) → citation → [tool_start/ui_action HIGHLIGHT_GRAPH_NODES/tool_result] → status → text_delta* → [ui_action RENDER_MERMAID] → done`. Lỗi AI (kể cả `BUDGET_EXCEEDED`, `recoverable: false`) được chuyển thành event `error` rồi vẫn gửi `done`. Câu hỏi bọc trong `<student_input>`; kênh `qna`/`lesson` có chỉ dẫn Socratic. Lịch sử 6 tin gần nhất; lưu vào `chat_sessions`/`chat_messages`. `sessionId` của người khác hoặc sai định dạng → tạo phiên mới.
- **Bảo mật:** `user_id` luôn lấy từ token; course/exam không thuộc user → `404 NOT_FOUND`.

### Contract v2.1 (sau khi merge `main` lúc 12:27)
- Submit: thứ tự 3 bước độc lập — (1) lưu điểm, (2) ghi journal `exam_reflection` (lỗi journal không làm mất điểm), (3) mastery. Response thêm `scoreDelta` (thang 10), `journalEntryId`, `weakTopics` (nhãn concept của câu sai + `mistakeTags`). `reflectionNote` được nối vào nội dung journal; `confidenceLevel` của sinh viên ghi đè mức suy ra từ điểm.
- Chat: system instruction dùng ngành/năm/GPA mục tiêu; `backgroundSummary` + 5 nhật ký gần nhất đưa vào prompt trong `<untrusted_document>`. `learning_style` chỉ dùng nếu hồ sơ cũ còn giá trị. Gợi ý sơ đồ Mermaid chuyển thành quy tắc chung.

### Kiểm thử (chạy thử ngày 05/12)
- `MOCK_AI=true pytest -q` trong `backend/` sau khi merge main: **43 passed** (13 core + 20 learning + 10 agents).
- Chạy thử trên PostgreSQL 16 với migration `0002`: journal của bài nộp hiện trong `GET /api/v1/journals` và `GET /api/v1/journals/exam-progress` (cùng `scoreDelta`). Response đề/nộp bài/SSE pass Zod của `frontend/src/contracts` trên `main` mới.
- Chạy thử trên **PostgreSQL 16 + pgvector** (`alembic upgrade head` + seed + uvicorn, `MOCK_AI=true`): generate/submit/list cho CO2003 và MT1003, chat stream qua `curl -N`, trả 404 cho course lạ.
- `check_guardrails.py --module m2`: PASSED.
- **Chưa chạy với Gemini thật** (không có credentials trong môi trường làm việc). Đường live được kiểm bằng gateway giả lập trả `LLMQuestionBatch`.

## 2. Việc cần làm tiếp theo
1. Chạy thử 1 lần với `MOCK_AI=false` trên máy có credentials: sinh đề 10 câu cho CO2003, gửi 1 tin chat. Kiểm tra `token_usage_logs`.
2. **(Báo M1)** `get_course_graph` thật cần đọc `user_concept_mastery` để màu heatmap phản ánh kết quả nộp bài. Stub hiện trả cố định `0.45`.
3. **(Báo M3)** Bật chế độ lai (live cho mock-exams và chat, mock cho phần còn lại), vì `NEXT_PUBLIC_USE_MOCK` đang là công tắc chung.
4. P0 còn lại theo v2.1: Workspace Lessons + quiz 4 câu (`record_study_milestone_journal`), Planner/auto-plan, HITL proposals. Socratic Snap và Flashcards/FSRS-6 đã chuyển P2 (hoãn).

## 3. Lưu ý tích hợp cho phiên sau
- Luôn gọi M1 qua `KnowledgeService` (test của M2 đang chạy với `StubKnowledgeService` nên không phụ thuộc tiến độ M1).
- Không bao giờ tin `user_id` từ LLM tool arguments — luôn lấy từ Backend dependency.
- Khi làm vòng ReAct đầy đủ: luôn giữ nguyên `response.candidates[0].content` khi đẩy lại lịch sử tool call (bảo toàn `thought_signature`; `GatewayResponse.raw_content` đã giữ sẵn).
- `backend/modules/` **không có** `__init__.py` (namespace package) để không đụng phạm vi M1.
- Câu hỏi lưu cả `correctIndex` trong `questions_json` và GET trả về luôn (frontend cần để chấm bản mock). Nếu muốn giấu đáp án khi đang làm bài thì cần đổi contract.
- Ở chế độ `MOCK_AI=true`, đề thi dùng câu mẫu xác định (có tiền tố `[Câu mẫu MOCK_AI]`).

## 4. Contract Change Requests gửi M0
- `POST /mock-exams/{id}/submit` trả thêm `alreadySubmitted`, `masteryUpdates[]`, `scoreDelta`, `journalEntryId`, `weakTopics[]` (chỉ thêm trường; `SubmitMockExamResponseSchema` của frontend vẫn pass).
- Payload `HIGHLIGHT_GRAPH_NODES` = `{nodeIds: string[], conceptKeys: string[]}`; payload `RENDER_MERMAID` = `{title, code}` (khớp frontend hiện tại).
