# HANDOFF — M1: Knowledge Ingestion, Hybrid RAG, GraphRAG & Exam DNA

- **Module:** `M1 — Knowledge, RAG & GraphRAG`
- **Owner:** Member 2 + AI
- **Cập nhật lần cuối:** 2026-12-05
- **Nhánh Git đang làm:** `feat/m1-knowledge-ingestion` (gốc `c4cf70a`)
- **Trạng thái hiện tại:** Thiết kế CP1 đưa ra review M0; triển khai vẫn `BLOCKED` cho tới khi chốt hai mục dưới đây. Chưa viết code.

## 1. Đã hoàn thành
- Đã chốt đặc tả kỹ thuật tại [SPEC.md](./SPEC.md) và hợp đồng DB/API tại [../00-shared-contracts.md](../00-shared-contracts.md).
- Đã xác nhận scaffold M0 có DB, router auto-mount, `StorageAdapterProtocol`, local adapter và `VertexGateway`. Hướng CP1 đã được người phụ trách M1 duyệt; đã lưu [Design Report](./DESIGN-CP1.md).
- Baseline: Python 3.12 trong môi trường scratch, `MOCK_AI=true pytest tests/core -q`: 11 pass. Suite này không xác minh upload CP1 hay PostgreSQL; Docker Engine chưa kết nối.

## 2. Việc cần làm tiếp theo
1. M0 chốt các yêu cầu dưới đây, phối hợp M3 đồng bộ kết quả batch và cập nhật shared contract trước khi viết code.
2. Triển khai CP1 theo Design Report; dùng local adapter của M0 thay vì dựng lại. Kiểm thử giới hạn, batch thành công một phần, SHA-256 dedup và phân quyền.
3. Triển khai Async State Machine Ingestion (`pymupdf` + Contextual Chunking + `VertexGateway.embed_texts`).
4. Triển khai `hybrid_search` (PostgreSQL `pgvector` + `tsvector/unaccent` + RRF $k=60$).
5. Triển khai Knowledge Graph extraction + `WITH RECURSIVE` prerequisite chain + Exam DNA Analyzer.
6. Viết đầy đủ unit/integration tests trong `backend/tests/knowledge/` (`MOCK_AI=true`).

## 3. Lưu ý tích hợp cho phiên sau
- Không sửa trực tiếp các bảng Nhóm C (của M2); chỉ ghi vào `documents`, `document_chunks`, `concept_nodes`, `concept_edges`, `exam_dna_reports`.
- Mọi hàm trong `backend/modules/knowledge/service.py` phải khớp chữ ký đã công bố để M2 import không lỗi.

## 4. Contract Change Requests gửi M0

- **CP1 — Kết quả batch (M0/M3):** Contract v2 chưa ghi response body/status cho batch. Đề xuất quá 10 file hoặc batch rỗng trả lỗi toàn request (`VALIDATION_ERROR` theo envelope chung). Batch hợp lệ về số lượng trả `202` với `{items, rejected}` khi có ít nhất một file được nhận hoặc trùng; nếu tất cả file bị từ chối, cần chốt response lỗi chứa kết quả từng file (bao gồm ánh xạ lỗi gateway). `items` dùng DTO tài liệu hiện hữu; `rejected` bắt đầu với `{filename, reason}` như bản nháp PR #1 của M3, đề nghị chốt thêm trường `index` tính từ 0 nếu cần phân biệt file cùng tên. Chốt `15 MB = 15 * 1024 * 1024` bytes cùng frontend. Trong bản nháp PR #1, client từ chối toàn batch nếu có file quá cỡ; M3 cần sửa để vẫn gửi các file hợp lệ và giữ kết quả từ chối riêng.
- **CP1 — Dependency PDF (M0):** Xác nhận PyMuPDF và thêm vào manifest backend được dùng bởi dev/container (`backend/requirements.txt`, đồng bộ `backend/pyproject.toml`). CP1 cần parser để xác thực PDF và thực thi ngưỡng 80 trang trước khi lưu chính thức hoặc gọi AI. Không thay manifest từ nhánh M1.
