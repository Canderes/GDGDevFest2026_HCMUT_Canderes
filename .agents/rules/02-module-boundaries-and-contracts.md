---
description: Enforce strict module file ownership, abstraction boundaries, and contract-first coordination across M0-M3.
---

# Rule 02 — Ranh giới Module & Hợp đồng Contract-First

## 1. Quyền Ghi Độc quyền (Exclusive Write Scope)
Mỗi Agent chỉ được tạo/sửa/xóa file trong đúng phạm vi module được giao:
- **M0 (Coordinator):** `AGENTS.md`, `GEMINI.md`, `SPECS.md`, `CHECKPOINTS.md`, `.agents/`, `.github/`, `docker-compose.yml`, `specs/00-shared-contracts.md`, `specs/m0-core-infra/`, `backend/core/`, `backend/db/`, `backend/main.py`.
- **M1 (Knowledge/RAG):** `backend/modules/knowledge/`, `backend/tests/knowledge/`, `specs/m1-knowledge-rag/`.
- **M2 (Agents/Learning):** `backend/modules/agents/`, `backend/modules/learning/`, `backend/tests/agents/`, `backend/tests/learning/`, `specs/m2-agents-learning/`.
- **M3 (Frontend):** `frontend/`, `specs/m3-frontend-canvas/`.

> **Vi phạm phạm vi file trong PR = M0 tự động Reject PR** (trừ khi đã có thỏa thuận bằng văn bản trong Issue/HANDOFF với M0).

## 2. Luật Trừu tượng & Giao tiếp Liên Module (Abstraction Laws)
- **M2 → M1:** M2 chỉ được import và gọi các phương thức công khai trong `backend/modules/knowledge/service.py` (`KnowledgeService`). **CẤM** M2 viết SQL ghi vào các bảng Nhóm B (`documents`, `document_chunks`, `concept_nodes`, `concept_edges`, `exam_dna_reports`).
- **M1 → M2:** M1 không được import bất kỳ file nào từ `backend/modules/agents/` hoặc `backend/modules/learning/` (tránh phụ thuộc vòng tròn).
- **M3 → Backend:** M3 chỉ giao tiếp qua REST API và Dual-Channel Typed SSE được định nghĩa tại `specs/00-shared-contracts.md`. Mọi kiểu dữ liệu ở `frontend/src/lib/` phải khớp 100% với contract.

## 3. Quy trình Thay đổi Contract (`specs/00-shared-contracts.md`)
- M1, M2, M3 **không tự ý sửa** tên trường JSON, endpoint, cột DB hay SSE event khác với `specs/00-shared-contracts.md`.
- Nếu phát hiện cần bổ sung/sửa contract: ghi rõ đề xuất vào mục **Contract Change Requests** trong `specs/m<X>-.../HANDOFF.md` (hoặc GitHub Issue gắn nhãn `contract-change`) để **M0** duyệt, cập nhật `00-shared-contracts.md` và thông báo đồng bộ cho toàn team.
