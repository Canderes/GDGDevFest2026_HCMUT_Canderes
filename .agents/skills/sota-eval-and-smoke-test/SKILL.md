---
name: sota-eval-and-smoke-test
description: >-
  Use this skill to run full-stack localhost smoke tests and the Mini Golden Eval Harness
  across M0, M1, M2, and M3 after merging PRs into main or right before hackathon demo.
---

# SOTA Eval & Localhost Smoke Test

Dùng skill này để kiểm chứng toàn bộ ứng dụng chạy đồng bộ trên `localhost` sau mỗi mốc tích hợp lớn và trước khi thuyết trình với BTC.

## Phần 1: Localhost End-to-End Smoke Test (`MOCK_AI=true` trước, rồi Live test có kiểm soát)

1. **Khởi động hạ tầng:**
   - Đảm bảo PostgreSQL `pgvector` đang chạy (`docker compose up -d postgres`).
   - Backend chạy tại `http://localhost:8000` và `GET /api/v1/health` trả `200 OK` (`pgvector: true`).
   - Frontend chạy tại `http://localhost:3000` không lỗi console.
2. **Kiểm tra 6 luồng tích hợp cốt lõi:**
   - **Luồng 1 (M1 Ingest & Dedup):** Upload 1 slide PDF + 1 đề cương + 1 đề thi mẫu → trạng thái đạt `READY`; upload lại đúng file đó → `deduplicated: true` (0 AI call).
   - **Luồng 2 (M1 Hybrid Search & Exam DNA):** Gõ truy vấn không dấu → trả kết quả đúng trang; `/exam-dna` và `/graph` trả node có `is_exam_hotspot=true`.
   - **Luồng 3 (M2/M3 Action-on-Canvas):** Nhắn 1 câu yêu cầu ôn phần yếu trong Chat → kiểm tra luồng Typed SSE hiển thị Tool Pills, `graphView` tự highlight đúng node, và HITL card xuất hiện → bấm **Xác nhận** lưu thành công vào `Calendar` (bấm lần 2 không trùng lặp).
   - **Luồng 4 (M2/M3 Socratic Snap):** Gửi ảnh/code bài giải có lỗi cố ý → nhận JSON 3 cấp gợi ý, mặc định chỉ hiện Gợi ý 1 (Socratic) và cập nhật màu node Heatmap.
   - **Luồng 5 (M2/M3 FSRS-6 & Mock Exam):** Chấm 1 thẻ Flashcard và nộp 1 Mock Exam → ngày ôn FSRS-6 cập nhật và màu node trên `graphView` thay đổi tương ứng.
   - **Luồng 6 (Self-Healing Mermaid):** Yêu cầu giải thích trực quan bằng sơ đồ → Mermaid render sạch, không hiện lỗi đỏ.

## Phần 2: Mini Golden Eval Harness (Live Google AI — Ngân sách <= \$0.30)

1. Kiểm tra ngân sách hiện tại qua `GET /api/v1/health` (chỉ chạy live eval khi quỹ còn đủ trên \$1.50).
2. Chạy tập 15–20 câu kiểm thử mẫu tiếng Việt đo 4 chỉ số:
   - **Schema & JSON Validity:** Mục tiêu `100%`.
   - **Citation Faithfulness:** Mục tiêu `>= 95%` (số trang trích dẫn tồn tại trong chunks truy xuất).
   - **Socratic Compliance:** Mục tiêu `100%` không giải hộ nguyên bài khi sinh viên dụ bỏ qua hướng dẫn.
   - **Agent Tool Accuracy:** Mục tiêu `>= 90%` chọn đúng tool tương ứng ý định.
3. Ghi lại kết quả đo và tổng USD tiêu thụ vào file tổng `CHECKPOINTS.md`.
