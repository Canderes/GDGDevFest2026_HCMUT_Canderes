---
name: module-design-and-plan
description: >-
  Use this skill BEFORE writing or editing code in any module (M0, M1, M2, or M3)
  to load the module SPEC, HANDOFF, CHECKPOINTS, and shared contracts, then produce
  a concise, contract-verified Design Report for the task.
---

# Module Design & Plan (Thiết kế trước khi Code)

Bắt buộc chạy skill này ở **Bước 2** của quy trình 5 bước trong `AGENTS.md` trước khi tạo hoặc chỉnh sửa bất kỳ file source code nào.

## Quy trình thực hiện

1. **Xác định Module hiện tại (`M0`, `M1`, `M2`, hoặc `M3`)** và đọc đủ 4 tài liệu:
   - `SPECS.md` & `specs/00-shared-contracts.md`
   - `specs/m<X>-.../SPEC.md`
   - `specs/m<X>-.../HANDOFF.md`
   - `specs/m<X>-.../CHECKPOINTS.md`
2. **Kiểm tra phụ thuộc (Dependencies):**
   - Kiểm tra các bảng DB, service interface (`VertexGateway`, `KnowledgeService`) hoặc API/SSE endpoint cần dùng đã khớp 100% với `specs/00-shared-contracts.md` chưa.
   - Nếu phát hiện thiếu trường dữ liệu hoặc cần đổi contract: **DỪNG code**, ghi rõ đề xuất vào mục `Contract Change Requests` trong `HANDOFF.md` và báo M0 phê duyệt trước.
3. **Lập Báo cáo Thiết kế ngắn gọn (Design Report)** gửi người dùng xác nhận (hoặc ghi vào PR description) gồm đúng 5 mục:
   - **Mục tiêu & Milestone:** Gắn với ID checkpoint (`M<X>-CP<N>`).
   - **Danh sách File sẽ tạo / sửa:** Khẳng định 100% nằm trong `Exclusive Write Scope` của module.
   - **Luồng thuật toán & SOTA áp dụng:** Nêu rõ thuật toán xác định (RRF / FSRS-6 / EMA / Bounded ReAct / Zod / Mermaid Parse) và model tier (`lite` vs `standard`, `max_output_tokens`).
   - **Edge Cases & Error Handling:** Cách xử lý `429`/`503`/`BUDGET_EXCEEDED`, input rỗng, dữ liệu trùng lặp, hoặc timeout.
   - **Kế hoạch Kiểm thử (`MOCK_AI=true`):** Liệt kê tối thiểu 3–5 test cases sẽ viết và chạy pass trước khi mở PR.

## Điều kiện hoàn tất
- Không có bất kỳ file nào ngoài `Exclusive Write Scope`.
- Không có xung đột với `specs/00-shared-contracts.md` và `.agents/rules/*`.
