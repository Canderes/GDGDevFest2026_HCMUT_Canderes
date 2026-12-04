# HANDOFF — M1: Knowledge Ingestion, Hybrid RAG, GraphRAG & Exam DNA

- **Module:** `M1 — Knowledge, RAG & GraphRAG`
- **Owner:** Member 2 + AI
- **Cập nhật lần cuối:** 2026-12-04
- **Nhánh Git đang làm:** *(chưa tạo — sẽ tạo `feat/m1-knowledge-ingestion` sau khi M0 merge `M0-CP2/CP3`)*
- **Trạng thái hiện tại:** `WAITING_M0`

## 1. Đã hoàn thành
- Đã chốt đặc tả kỹ thuật tại [SPEC.md](./SPEC.md) và hợp đồng DB/API tại [../00-shared-contracts.md](../00-shared-contracts.md).

## 2. Việc cần làm tiếp theo (Sau khi pull `main` có M0 core)
1. Chạy skill `module-design-and-plan` để chốt Design Report cho `backend/modules/knowledge/`.
2. Triển khai `StorageAdapter` (Local FS + interface GCS) và SHA-256 Deduplication.
3. Triển khai Async State Machine Ingestion (`pymupdf` + Contextual Chunking + `VertexGateway.embed_texts`).
4. Triển khai `hybrid_search` (PostgreSQL `pgvector` + `tsvector/unaccent` + RRF $k=60$).
5. Triển khai Knowledge Graph extraction + `WITH RECURSIVE` prerequisite chain + Exam DNA Analyzer.
6. Viết đầy đủ unit/integration tests trong `backend/tests/knowledge/` (`MOCK_AI=true`).

## 3. Lưu ý tích hợp cho phiên sau
- Không sửa trực tiếp các bảng Nhóm C (của M2); chỉ ghi vào `documents`, `document_chunks`, `concept_nodes`, `concept_edges`, `exam_dna_reports`.
- Mọi hàm trong `backend/modules/knowledge/service.py` phải khớp chữ ký đã công bố để M2 import không lỗi.

## 4. Contract Change Requests gửi M0
- *(Không có)*
