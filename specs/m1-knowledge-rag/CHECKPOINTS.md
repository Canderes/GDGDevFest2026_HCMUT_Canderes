# CHECKPOINTS — M1: Knowledge, RAG & GraphRAG

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M1-CP1` | Upload lẻ/batch + SHA-256 Dedup + trạng thái `UPLOADED` | `DONE` | `ccb0d3c` | Đã vào `main`; xác minh nhận PDF qua UI/backend. |
| `M1-CP2` | State Machine + retry + Contextual Chunking + Multimodal Page Fallback + Batch Embeddings | `DONE` | `ccb0d3c` | Đã vào `main`; bản sửa `content_tsv` nằm trên nhánh CP5 chờ review. Chưa tự phục hồi sau restart. |
| `M1-CP3` | Hybrid Search RRF (`pgvector` + FTS `unaccent`) + `/search` endpoint | `DONE` | `ccb0d3c` | Đã vào `main`; truy vấn SQL và đọc trích dẫn qua UI đã được kiểm thử. |
| `M1-CP4` | Knowledge Graph Extraction + `WITH RECURSIVE` Prerequisite Chain | `DONE` | `ccb0d3c` | Đã vào `main`; gộp nguồn, chống chu trình và đọc đồ thị pass trong kiểm thử. |
| `M1-CP5` | Exam DNA Analyzer (`exam` ↔ `curr`/`slides`) + `/exam-dna` & `/graph` | `IN_REVIEW` | `feat/m1-cp5-postgres` | 69 test backend pass (`MOCK_AI=true`); hai PDF MIT `READY` trên PostgreSQL; chưa kiểm tra Gemini thật. |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| 2026-12-05 | 3/30 test M2 fail khi M1 thật được auto-load | Fixture M2 không có dữ liệu tài liệu nhưng kỳ vọng citation/RAG từ stub. | `8a9833e` trên `main` đã thêm fixture RAG; cả ba ca pass trên nhánh CP5 mới. |
| 2026-12-05 | PDF `FAILED` ở `PARSING_PAGES` trên PostgreSQL | ORM gửi giá trị cho cột sinh tự động `content_tsv`. | M1 chỉ insert cột ghi được; retry cả hai PDF đạt `READY`, có FTS/embedding và truy vấn từ UI. |
| 2026-12-05 | Quiz 1 không có câu trong Exam DNA mock | Mock không nhận nhãn `Problem`. | Sửa nhận diện, xác minh 9 câu/đúng trang; không gán trọng số nếu không khớp concept. |
| 2026-12-05 | Hai worker có thể cùng gọi phân loại tên PDF mơ hồ | Khóa theo hash là cục bộ; ràng buộc DB chỉ bảo vệ việc ghi tài liệu. | Probe PostgreSQL xác nhận một ID/object/lượt parse; dùng loại tài liệu rõ để tránh phân loại không cần thiết. |
| 2026-12-05 | Worker bị dừng giữa embedding, retry `409` sau restart | `BackgroundTasks` không tự lấy lại job; retry chỉ nhận `FAILED`. | Xác minh phục hồi có giám sát trên DB thử nghiệm và giữ nguyên chunks; chưa có tự phục hồi production. |
