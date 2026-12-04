---
description: Enforce SOTA engineering practices for Hybrid RAG, deterministic learning math, bounded agents, SSE UI, Mermaid self-healing, and security.
---

# Rule 04 — Chất lượng Kỹ thuật SOTA, Độ ổn định & Bảo mật

## 1. Toán học Xác định thay vì để LLM đoán (\$0 AI Token)
- **Flashcards:** Bắt buộc dùng thuật toán **FSRS-6** (DSR: Difficulty, Stability, Retrievability) — không dùng SM-2 và không gọi LLM để tính ngày ôn tiếp theo.
- **Mastery Heatmap:** Tính bằng công thức EMA xác định + màu `<0.5 red | 0.5-0.79 yellow | >=0.8 green`.
- **Priority Planning:** Xếp ưu tiên ôn tập bằng công thức `Priority = max(exam_weight, 0.2) * (1 - mastery) * urgency` kèm prerequisite ordering trước khi để LLM diễn đạt văn bản.

## 2. Độ ổn định cho RAG, Graph & Multimodal
- **SHA-256 Deduplication:** Không bao giờ re-embed/re-parse file trùng hash trong cùng môn học.
- **Hybrid Search RRF ($k=60$):** Luôn kết hợp `pgvector` HNSW + PostgreSQL `tsvector` (`simple` + `unaccent`) trong 1 SQL CTE.
- **Cycle-Safe Graph:** Mọi truy vấn đệ quy `WITH RECURSIVE` trên `concept_edges` phải có mảng `visited_path` chống vòng lặp vô hạn.
- **Nén ảnh đầu vào:** Ảnh chụp bài viết tay hoặc trang PDF scan phải resize chiều rộng tối đa `1024px` (JPEG 80%) trước khi gửi Gemini Multimodal.

## 3. Độ ổn định cho AI Agent & Giao diện
- **Bounded ReAct:** Khóa cứng `MAX_TOOL_ITERATIONS = 4`, `STEP_TIMEOUT_SEC = 20`. Khi trả `function_response`, **giữ nguyên nguyên bản `response.candidates[0].content`** để bảo toàn `thought_signature`.
- **Dual-Channel Typed SSE + Zod:** Frontend validate mọi SSE event bằng Zod; cấm dùng regex parse text để điều khiển UI.
- **HITL + Idempotency:** Tool ghi dữ liệu (`schedule`, `flashcard`) chỉ được phát đề xuất (`PROPOSE_*`) có `proposal_id` duy nhất; chỉ ghi DB khi người dùng xác nhận 1-click.
- **Self-Healing Mermaid:** Frontend luôn chạy `mermaid.parse()` trước khi render; nếu lỗi chỉ gọi `/api/v1/mermaid/repair` tối đa **1 lần**, sau đó fallback sang Step Cards.
- **Generate–Verify–Guide:** Socratic Snap bắt buộc kiểm chứng bằng `code_execution` và trả đủ 3 cấp gợi ý trong 1 response JSON duy nhất (`response_schema`).

## 4. Bảo mật & Chống Prompt Injection
- **Delimiter Isolation:** Mọi nội dung trích từ PDF hoặc input sinh viên đưa vào prompt phải bọc trong thẻ phân cách rõ (`<untrusted_document>...</untrusted_document>`, `<student_input>...</student_input>`).
- **Backend-Enforced Identity:** Không bao giờ khai báo `user_id` làm tham số trong FunctionDeclaration cho LLM tự điền; Backend luôn tiêm `user_id` từ middleware xác thực vào mọi hàm DB/Tool.
