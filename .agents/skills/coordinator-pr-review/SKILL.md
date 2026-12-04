---
name: coordinator-pr-review
description: >-
  Use this skill ONLY as M0 (Coordinator / Lead Reviewer) when reviewing an incoming
  Pull Request from M1, M2, or M3 before approving and merging it into main.
---

# Coordinator PR Review Protocol (Thẩm định PR của M0)

Skill chuyên biệt dành cho **M0 (Bạn + Coordinator AI)** nhằm đảm bảo 100% tính toàn vẹn, tương thích liên module và độ ổn định trước khi merge vào `main`.

## Quy trình Thẩm định 6 Cổng (6-Gate Audit)

1. **Cổng 1 — Phạm vi & Kỷ luật Module (Scope Gate):**
   - Kiểm tra danh sách file thay đổi trong PR (hoặc chạy `check_guardrails.py --module m<X>`).
   - **REJECT ngay** nếu PR sửa file ngoài `Exclusive Write Scope` hoặc tự ý sửa `specs/00-shared-contracts.md` chưa được duyệt.

2. **Cổng 2 — 100% Google AI & Ngân sách \$5 (Policy & FinOps Gate):**
   - Xác nhận không có SDK AI ngoài Google, không khởi tạo `genai.Client()` trực tiếp ngoài `VertexGateway`, không có dịch vụ GCP tính phí cố định.
   - Kiểm tra mọi lời gọi LLM có đặt `max_output_tokens`, chọn đúng `task_tier` (`lite` ưu tiên cho tác vụ nhẹ), có cơ chế xử lý `BUDGET_EXCEEDED` / fallback.

3. **Cổng 3 — Tương thích Hợp đồng (Contract & Integration Gate):**
   - Đối chiếu từng endpoint, JSON schema, DB column, `KnowledgeService` method và `AgentStreamEvent` với `specs/00-shared-contracts.md`.
   - Đảm bảo không gây circular import và không làm vỡ module khác đang chạy trên `main`.

4. **Cổng 4 — Chất lượng SOTA & Bảo mật (SOTA & Security Gate):**
   - M1: có SHA-256 dedup, RRF $k=60$ + `unaccent`, `WITH RECURSIVE` chống chu trình, ảnh resize <= `1024px`.
   - M2: có `MAX_TOOL_ITERATIONS = 4`, giữ `thought_signature`, HITL `proposal_id` idempotent, FSRS-6 / EMA / Priority xác định, tiêm `user_id` từ Backend (không từ LLM), Delimiter Isolation.
   - M3: validate SSE bằng Zod, `mermaid.parse()` + max 1 repair + fallback card, chống double-click khi confirm proposal, không lộ key ở Frontend.

5. **Cổng 5 — Bằng chứng Kiểm thử Thực tế (Verification Gate):**
   - Xác nhận PR có bằng chứng test pass với `MOCK_AI=true` (và tự checkout chạy lại test trên máy Coordinator nếu PR chạm logic phức tạp).

6. **Cổng 6 — Bàn giao & Checkpoints (Continuity Gate):**
   - Xác nhận tác giả đã cập nhật `specs/m<X>-.../HANDOFF.md` và `CHECKPOINTS.md`.

## Kết luận Review & Hành động sau Merge
- Xuất báo cáo review ngắn gọn theo 6 cổng (`PASS` / `BLOCKER` kèm file & dòng cụ thể).
- Nếu tất cả 6 cổng `PASS`: **Approve → Squash & Merge** vào `main`, sau đó **M0 cập nhật trạng thái module & Issue Log trong file tổng [CHECKPOINTS.md](../../../CHECKPOINTS.md)**.
- Nếu bất kỳ cổng nào `BLOCKER`: chọn **Request Changes**, liệt kê rõ từng mục cần sửa và không merge.
