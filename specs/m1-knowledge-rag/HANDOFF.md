# HANDOFF — M1: Knowledge Ingestion, Hybrid RAG, GraphRAG & Exam DNA

- **Module:** `M1 — Knowledge, RAG & GraphRAG`
- **Owner:** Member 2 + AI
- **Nhánh Git đang làm:** `feat/m1-cp1-upload` (base `debc6e4`)
- **Trạng thái hiện tại:** CP1–CP4 đã triển khai cục bộ; chưa merge. Chưa chạy FastAPI với PostgreSQL Docker hay giao diện thật.

## 1. Đã hoàn thành
- Đã chốt đặc tả kỹ thuật tại [SPEC.md](./SPEC.md) và hợp đồng DB/API tại [../00-shared-contracts.md](../00-shared-contracts.md).
- Đã triển khai upload lẻ, batch và danh sách tài liệu theo [Design Report CP1](./DESIGN-CP1.md): phân quyền theo môn, giới hạn file/trang, auto-classify qua Gateway khi cần, SHA-256 dedup và lưu trạng thái `UPLOADED`.
- `MOCK_AI=true`: 11 test API pass trên SQLite và storage tạm. Kiểm tra các ca batch 0/11 tệp, file vượt dung lượng/số trang, chỉ số multipart, nhận một phần, dedup và thứ tự lỗi khi từ chối tất cả.
- [CP2–CP4](./DESIGN-CP2-CP4.md): Upload kích hoạt xử lý nền, đọc PDF từng trang và dùng JPEG fallback; chunk lưu trích dẫn theo trang; embedding theo lô 768 chiều và retry đúng bước. `/search` có Hybrid RRF, `/graph` trả graph và Mastery của người dùng, `KnowledgeService` cung cấp truy vấn tiên quyết chống chu trình.
- Kiểm chứng `MOCK_AI=true`: 28 test M0 + M1 chạy với SQLite; SQL PostgreSQL RRF và recursive CTE chạy qua PGlite/pgvector/unaccent trên schema tối thiểu. Đây không phải kiểm chứng Docker, driver asyncpg, Alembic hoặc mô hình thật.

## 2. Việc cần làm tiếp theo
1. Tiếp tục CP5: phân tích đề thi cũ, cập nhật trọng số/hotspot theo chủ đề và xuất báo cáo Exam DNA. `KnowledgeService.get_exam_dna` hiện chỉ đọc báo cáo đã có, không trả dữ liệu giả.
2. Đồng bộ `main` trước khi mở PR và xác minh upload → xử lý → search/graph trên FastAPI + PostgreSQL + M3. Kiểm tra upload trùng đồng thời trên PostgreSQL.

## 3. Lưu ý tích hợp cho phiên sau
- Không sửa trực tiếp các bảng Nhóm C (của M2); chỉ ghi vào `documents`, `document_chunks`, `concept_nodes`, `concept_edges`, `exam_dna_reports`.
- Mọi hàm trong `backend/modules/knowledge/service.py` phải khớp chữ ký đã công bố để M2 import không lỗi.
- Upload trả `UPLOADED` trước khi bắt đầu background task. FastAPI `BackgroundTasks` không tự khôi phục công việc đang chạy qua restart; adapter vẫn ghi từng file dưới dạng bytes, không phải upload streaming đầu cuối.

## 4. Contract Change Requests gửi M0
- *(Không có)*
