---
name: contract-and-integration-check
description: >-
  Use this skill AFTER implementing code in M0, M1, M2, or M3 and BEFORE creating
  a GitHub Pull Request to verify module file boundaries, Google AI-only compliance,
  $5 budget guardrails, contract alignment, and automated test passage under MOCK_AI=true.
---

# Contract & Integration Check (Kiểm tra Tương thích trước PR)

Bắt buộc chạy skill này ở **Bước 4** trước khi mở Pull Request để đảm bảo module mới **chạy đúng và không phá vỡ hệ thống hiện tại**.

## Các bước kiểm tra bắt buộc

1. **Chạy script kiểm tra Guardrails tự động:**
   ```bash
   python3 .agents/skills/contract-and-integration-check/scripts/check_guardrails.py --module <m0|m1|m2|m3>
   ```
   Script sẽ tự động kiểm tra:
   - Mọi file thay đổi so với `main` nằm đúng `Exclusive Write Scope` của module.
   - Không có import AI ngoài Google (`openai`, `anthropic`, `groq`, `cohere`, `mistralai`, `google.generativeai`).
   - Không khởi tạo trực tiếp `genai.Client(` ngoài `backend/core/vertex_gateway.py`.
   - Không có secret/API key bị hardcode trong diff.

2. **Chạy bộ Kiểm thử Tự động theo Module (BẮT BUỘC `MOCK_AI=true`):**
   - **M0:** `MOCK_AI=true pytest backend/tests/core -v`
   - **M1:** `MOCK_AI=true pytest backend/tests/knowledge -v`
   - **M2:** `MOCK_AI=true pytest backend/tests/agents backend/tests/learning -v`
   - **M3:**
     ```bash
     cd frontend && npm run typecheck && npm run lint && npm test
     ```

3. **Đối chiếu Hợp đồng (`specs/00-shared-contracts.md`):**
   - Với Backend (M0/M1/M2): xác nhận mọi Pydantic Request/Response model, tên endpoint `/api/v1/...`, tên bảng/cột DB và SSE event JSON khớp chính xác 100% tài liệu contract.
   - Với Frontend (M3): xác nhận `frontend/src/lib/sse-schema.ts` và API types khớp 100% contract, không gọi AI trực tiếp từ trình duyệt.

4. **Kiểm tra khả năng khởi chạy trên Localhost:**
   - Xác nhận không có lỗi import vòng tròn (`circular import`) khi nạp `backend/main.py` hoặc build `frontend`.

## Điều kiện đạt PASS
- `check_guardrails.py` thoát với mã `0` (0 vi phạm).
- 100% unit/contract tests và typecheck/lint **PASS**.
- Lưu lại toàn bộ terminal output để dán vào mục **Bằng chứng Kiểm thử** của Pull Request.
