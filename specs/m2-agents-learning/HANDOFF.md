# HANDOFF — M2: AI Agents, Socratic Engine, Content Gen, FSRS-6 & Planner

- **Module:** `M2 — Agents, Socratic & Learning Engine`
- **Owner:** Member 3 + AI
- **Cập nhật lần cuối:** 2026-12-04
- **Nhánh Git đang làm:** *(chưa tạo — sẽ tạo `feat/m2-learning-core` sau khi M0 merge `M0-CP2/CP3`)*
- **Trạng thái hiện tại:** `WAITING_M0`

## 1. Đã hoàn thành
- Đã chốt đặc tả kỹ thuật tại [SPEC.md](./SPEC.md) và hợp đồng SSE/REST/DB tại [../00-shared-contracts.md](../00-shared-contracts.md).

## 2. Việc cần làm tiếp theo
1. Chạy skill `module-design-and-plan` chốt cấu trúc `backend/modules/learning/` và `backend/modules/agents/`.
2. Triển khai lớp thuật toán xác định (\$0 AI) trước: `fsrs_service.py` (FSRS-6), `mastery_service.py` (EMA + màu Heatmap), `planner_service.py` (Priority formula + Prerequisite ordering).
3. Triển khai Content Generator (`flashcards` + `mock_exams` qua `response_schema`) và `POST /api/v1/mermaid/repair`.
4. Triển khai **Socratic Snap & Verify** (`Generate–Verify–Guide` + `code_execution`).
5. Triển khai **Bounded ReAct Agent (`MAX_STEPS=4`) + Dual-Channel Typed SSE + 6 Tools + HITL Proposals** (`confirm`/`reject` idempotent).
6. Viết đầy đủ unit/contract tests trong `backend/tests/agents/` & `backend/tests/learning/` (`MOCK_AI=true`).

## 3. Lưu ý tích hợp cho phiên sau
- Luôn gọi M1 qua `KnowledgeService` (có thể mock `KnowledgeService` trong unit test của M2 để không bị phụ thuộc tiến độ M1).
- Không bao giờ tin `user_id` từ LLM tool arguments — luôn lấy từ Backend dependency.
- Luôn giữ nguyên `response.candidates[0].content` khi đẩy lại lịch sử tool call (bảo toàn `thought_signature`).

## 4. Contract Change Requests gửi M0
- *(Không có)*
