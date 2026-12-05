# SPEC — M2: AI Agents, Socratic Engine, Content Gen, FSRS-6 & Planner

- **Owner:** Member 3 + AI
- **Exclusive Write Scope:** `backend/modules/agents/`, `backend/modules/learning/`, `backend/tests/agents/`, `backend/tests/learning/`, `specs/m2-agents-learning/`
- **Dependencies:** `VertexGateway`, `backend/core/journal_service.py` (Auto-Journal), `Depends(get_knowledge_service)` (tự dùng `StubKnowledgeService` trước khi M1 merge), DB tables Nhóm A & C (`specs/00-shared-contracts.md` v2.1)
- **Master Plan & Extensibility:** [specs/01-execution-plan-and-extensibility.md](../01-execution-plan-and-extensibility.md)

> **Trọng tâm P0 Core Flow & Quyền Mở rộng Hiệu suất:**
> - **Tập trung 100% vào P0:** Workspace Lessons + Quiz 4 câu đóng sách, Exam Studio (GK/CK + **Auto Exam Journal**), Study Planner + Mastery Heatmap, và Agent Orb (Bounded ReAct + Dual-Channel SSE + HITL).
> - **P2 DEFERRED (tạm hoãn đầu tư sâu):** Tab 6 FSRS-6 Flashcards/Badges & Tab 7 Socratic Snap ảnh — chỉ mở rộng sau khi P0 chạy toàn vẹn trên Localhost.
> - **Auto-Journal (Không ghi thủ công):** Bắt buộc gọi `record_exam_completion_journal(...)` khi nộp đề và `record_study_milestone_journal(...)` khi vượt qua quiz/hoàn tất task; Agent đọc `background_summary` + `get_user_journal_context_summary(...)` thay cho style tags.
> - **Mở rộng hiệu suất:** M2 Agent được tự do tối ưu concurrency batch sinh đề (`<= 15` câu/lượt), caching bài giảng, prompt compression và thêm helper/tool nội bộ trong phạm vi M2.

---

## 1. Mục tiêu Module
Xây dựng toàn bộ "bộ não học tập thông minh" của ứng dụng: **Bounded ReAct Agent điều khiển trực tiếp UI qua Typed SSE**, **Socratic Snap & Verify có tự kiểm chứng bằng Python**, **Sinh Flashcard/Mock Exam chuẩn JSON**, **FSRS-6**, **Mastery Heatmap + Prerequisite Backtracking** và **Lập lịch ôn thi theo công thức ưu tiên**.

## 2. Yêu cầu Kỹ thuật Chi tiết

### 2.1. Bounded ReAct Agent & Dual-Channel Typed SSE (`Agent Action-on-Canvas`)
- Endpoint `POST /api/v1/courses/{course_id}/chat/stream` trả về `StreamingResponse(media_type="text/event-stream")` theo đúng union `AgentStreamEvent` trong `specs/00-shared-contracts.md`.
- **Giới hạn an toàn bắt buộc:** `MAX_TOOL_ITERATIONS = 4`, `STEP_TIMEOUT_SEC = 20`. Khi append model turn sau tool call, **giữ nguyên `response.candidates[0].content`** (bảo toàn `thought_signature`).
- **Sliding Window Context:** Chỉ gửi 6–8 tin nhắn gần nhất + `user_profiles` (`major`, `academic_year`, `target_gpa`, `background_summary` — không cần style tags) + `get_user_journal_context_summary(...)` + trạng thái các node đỏ/vàng để hiểu sâu người dùng mà vẫn tiết kiệm token.
- **Bộ 6 Tool cốt lõi của Agent** (`backend/modules/agents/tools.py` — Backend luôn tự tiêm `user_id` & `course_id`, không nhận từ prompt):
  1. `search_course_rag(query)` *(Read)* → Gọi `KnowledgeService.hybrid_search`, phát sự kiện `citation`.
  2. `highlight_graph_nodes(concept_keys)` *(Read/UI)* → Phát `ui_action: HIGHLIGHT_GRAPH_NODES`.
  3. `get_weak_concepts_with_prereqs()` *(Read)* → Trả các node đỏ kèm chuỗi tiên quyết từ M1.
  4. `propose_flashcards(topic, count)` *(HITL Write)* → Tạo proposal trong `agent_proposals`, phát `ui_action: PROPOSE_FLASHCARDS`.
  5. `propose_schedule_plan(days_ahead, focus_concept_keys)` *(HITL Write)* → Tính lịch bằng công thức Priority rồi phát `ui_action: PROPOSE_SCHEDULE`.
  6. `render_mermaid_diagram(title, diagram_type, mermaid_code)` *(UI)* → Validate cơ bản + phát `ui_action: RENDER_MERMAID`.
- Endpoint `POST /api/v1/proposals/{proposal_id}/confirm` phải **idempotent** (gọi nhiều lần chỉ commit 1 lần).

### 2.2. *(P2 DEFERRED)* Socratic Snap & Verify (`Generate – Verify – Guide`)
*(Tạm hoãn đầu tư sâu cho tới khi P0 Core Flow đạt 100% toàn vẹn trên Localhost.)*
- Endpoint `POST /api/v1/courses/{course_id}/socratic-snap` nhận ảnh bài viết tay (resize <= `1024px`) hoặc đoạn code + đề bài.
- Gọi `VertexGateway.generate_multimodal(..., task_tier="standard", enable_code_execution=True, response_schema=SocraticVerifySchema)` để:
  1. Đọc bước làm của sinh viên.
  2. Chạy Python sandbox kiểm chứng đáp án & chỉ ra đúng `first_error_step_index`.
  3. Trả JSON 3 tầng (`hint_level_1_socratic`, `hint_level_2_detailed`, `full_solution_hidden`) trong **1 lần gọi duy nhất**.
- Cập nhật điểm thành thạo vào `user_concept_mastery` cho các `related_concept_keys`.

### 2.3. *(P0 CORE)* Workspace Lessons (3-in-1 + 4 Câu Đóng Sách), Exam Studio (GK/CK + Auto Exam Journal) & Mermaid
- **Workspace Lessons (`POST /api/v1/schedules/{id}/lessons`):** Sinh **lazy từng concept** bằng `task_tier="lite"` (`response_schema=LessonConceptSchema`) tích hợp trọn 3 phần (*Bản chất lý thuyết* + *Minh họa/Ví dụ/Mermaid* + *Thực chiến đề thi*) kèm đúng **4 câu quiz đóng sách**, **cache vĩnh viễn vào bảng `concept_lessons`** để tái sử dụng tốn \$0. Chấm 4 câu tại `POST /api/v1/lessons/{id}/quiz/submit` hoàn toàn bằng logic xác định (\$0 AI), cập nhật Heatmap và **tự động gọi `record_study_milestone_journal(...)`**.
- **Exam Studio (`GET/POST .../mock-exams`):** Hỗ trợ phân loại `period ('midterm'|'final')`, `difficulty ('basic'|'sample_match'|'hard'|'weak_focus')`, `followSampleExam` (mặc định `true` bám Exam DNA) và `questionCount (10..50)`. **Luật bảo vệ \$5 & chống cắt cụt JSON:** sinh theo lô tối đa **10–15 câu/lần gọi `flash-lite`** rồi gộp thành đề hoàn chỉnh lưu vào `mock_exams`; chấm điểm hoàn toàn xác định (\$0 AI) tại `POST .../submit` và **tự động gọi `record_exam_completion_journal(...)`** (tự tính `scoreDelta` & gom `weak_topics` từ câu sai — không bắt sinh viên viết tay).
- ***(P2 Deferred)* Gamification & Streak (`GET /api/v1/gamification/summary`, `POST /focus-log`):** 100% SQL trên `user_daily_activity` (\$0 AI).
- Endpoint `POST /api/v1/mermaid/repair` gọi duy nhất 1 lượt `flash-lite` (`max_output_tokens=512`).

### 2.4. Thuật toán Học tập Xác định (\$0 AI Token)
- **FSRS-6 Scheduler (`backend/modules/learning/fsrs_service.py`):** Dùng thư viện `fsrs` (hoặc thuật toán DSR chuẩn FSRS-6) tính `due_at`, `stability`, `difficulty` sau mỗi lần review (`rating 1..4`).
- **Mastery Heatmap & Prerequisite Backtracking (`backend/modules/learning/mastery_service.py`):**
  - Cập nhật EMA có trọng số: `mastery_new = (1 - alpha) * mastery_old + alpha * score`.
  - Mapping màu: `< 0.5 → "red"`, `0.5..0.79 → "yellow"`, `>= 0.8 → "green"`.
- **Auto-Plan Scheduler (`backend/modules/learning/planner_service.py`):**
  - Tính `Priority(v) = max(exam_weight, 0.2) * (1 - mastery) * urgency_factor(days_until_exam)`.
  - Nếu node $v$ có node cha tiên quyết $u$ bị đỏ (`mastery < 0.5`), tự động chèn $u$ vào khung giờ học **trước** $v$.

## 3. Tiêu chí Nghiệm thu (Acceptance Criteria)
- [ ] Stream SSE phát đúng schema union `AgentStreamEvent`, dừng an toàn sau tối đa 4 vòng tool call.
- [ ] Xác nhận cùng 1 `proposal_id` hai lần không tạo trùng bản ghi `study_schedules` / `flashcards`.
- [ ] Unit test FSRS-6, Mastery EMA, Prerequisite Ordering và Exam DNA Priority chạy xác định 100% (\$0 AI).
- [ ] Socratic Snap & Verify trả đủ 3 cấp độ gợi ý đúng schema và cập nhật `user_concept_mastery`.
- [ ] Toàn bộ test trong `backend/tests/agents/` & `backend/tests/learning/` pass 100% với `MOCK_AI=true`.
