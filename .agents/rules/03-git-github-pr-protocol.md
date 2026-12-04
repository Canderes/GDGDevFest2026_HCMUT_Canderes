---
description: Standardize Git branching, Conventional Commits, Pull Requests, Handoff logs, and Coordinator review gates.
---

# Rule 03 — Quy chuẩn Git, GitHub PR & Bàn giao (Handoff Protocol)

## 1. Quy chuẩn Nhánh & Commit
- **Cấm push trực tiếp lên `main`:** Mọi thay đổi bắt buộc đi qua Pull Request để M0 (Coordinator) review và Squash & Merge.
- **Đặt tên nhánh:** `<type>/m<0|1|2|3>-<mo-ta-ngan>`
  - Ví dụ: `feat/m1-hybrid-rrf-search`, `feat/m2-socratic-snap`, `feat/m3-graph-heatmap`, `fix/m0-circuit-breaker`.
- **Conventional Commits:** `<type>(m<X>): <mô tả ngắn gọn>`
  - Ví dụ: `feat(m1): add pgvector + unaccent RRF hybrid search`, `test(m2): add deterministic FSRS-6 unit tests`.

## 2. Điều kiện Bắt buộc trước khi Mở Pull Request
Một PR chỉ hợp lệ để M0 review khi thỏa mãn **đủ 5 điều kiện**:
1. Đã chạy skill `module-design-and-plan` trước khi viết code.
2. Đã chạy skill `contract-and-integration-check` và đính kèm **output test pass thực tế** (`MOCK_AI=true`).
3. Đã chạy skill `pr-handoff-and-checkpoint`:
   - Cập nhật `specs/m<X>-.../HANDOFF.md` (đã làm gì, bước tiếp theo, lưu ý cho phiên AI kế tiếp).
   - Cập nhật `specs/m<X>-.../CHECKPOINTS.md` (trạng thái milestone + notes về lỗi đã gặp & cách xử lý).
4. Điền đầy đủ `.github/pull_request_template.md`.
5. Đã `git pull --rebase origin main` để đảm bảo không có merge conflict.

## 3. Tiêu chuẩn Review của M0 (Coordinator)
- M0 thẩm định mọi PR bằng skill `coordinator-pr-review`.
- PR bị gắn `REQUEST_CHANGES` phải sửa lỗi triệt để trên cùng nhánh và cập nhật lại bằng chứng test + `CHECKPOINTS.md` trước khi yêu cầu review lại.
