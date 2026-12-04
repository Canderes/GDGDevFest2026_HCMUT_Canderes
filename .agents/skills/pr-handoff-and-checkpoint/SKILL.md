---
name: pr-handoff-and-checkpoint
description: >-
  Use this skill AFTER passing contract-and-integration-check to update the module
  HANDOFF.md and CHECKPOINTS.md files and prepare a clean, review-ready GitHub Pull Request
  for Coordinator (M0) review.
---

# PR Handoff & Checkpoint (Bàn giao & Mở Pull Request)

Bắt buộc chạy skill này ở **Bước 5** để đảm bảo tính liền mạch giữa các phiên làm việc AI và cung cấp đầy đủ thông tin cho M0 review PR.

## Quy trình thực hiện

1. **Cập nhật `specs/m<X>-.../HANDOFF.md`:**
   - Cập nhật ngày, tên nhánh đang làm và trạng thái (`IN_REVIEW`).
   - Liệt kê ngắn gọn: (a) Những gì vừa hoàn thành, (b) Bước tiếp theo phiên sau cần làm, (c) Lưu ý kỹ thuật / giả định quan trọng, (d) Yêu cầu thay đổi Contract gửi M0 (nếu có).
2. **Cập nhật `specs/m<X>-.../CHECKPOINTS.md`:**
   - Cập nhật trạng thái từng milestone (`IN_PROGRESS` / `IN_REVIEW` / `DONE`).
   - **Bắt buộc ghi lại trong bảng Error & Fix Log** bất kỳ lỗi môi trường, bug thư viện, sai lệch schema hoặc vấn đề hiệu năng nào đã gặp kèm cách sửa để tránh lặp lại.
3. **Đồng bộ với `main` và kiểm tra diff cuối cùng:**
   ```bash
   git fetch origin main
   git rebase origin/main
   git status
   ```
   Chạy lại `check_guardrails.py` và test nếu vừa rebase có thay đổi.
4. **Commit theo Conventional Commits & Tạo Pull Request:**
   - Commit mẫu: `feat(m1): implement pgvector + unaccent RRF hybrid search`
   - Push nhánh `feat/m<X>-<slug>` và mở PR vào `main` (có thể dùng GitHub MCP hoặc `gh pr create`) điền đầy đủ theo `.github/pull_request_template.md`, dán nguyên văn output test pass vào PR description.

## Điều kiện hoàn tất
- `HANDOFF.md` và `CHECKPOINTS.md` của module đã được commit cùng PR.
- PR có đủ Design Summary, Compliance Checklist và Test Evidence.
