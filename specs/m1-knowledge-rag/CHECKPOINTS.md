# CHECKPOINTS — M1: Knowledge, RAG & GraphRAG

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M1-CP1` | Upload lẻ/batch + SHA-256 Dedup + trạng thái `UPLOADED` | `IN_PROGRESS` | `0ec5801` | Đã push; API pass trên SQLite; chưa xác minh PostgreSQL/M3. |
| `M1-CP2` | State Machine + retry + Contextual Chunking + Multimodal Page Fallback + Batch Embeddings | `IN_PROGRESS` | `0ec5801` | API mô phỏng lỗi embedding và retry dùng lại chunks pass. |
| `M1-CP3` | Hybrid Search RRF (`pgvector` + FTS `unaccent`) + `/search` endpoint | `IN_PROGRESS` | `0ec5801` | Test API SQLite và chạy truy vấn SQL bằng PGlite pass. |
| `M1-CP4` | Knowledge Graph Extraction + `WITH RECURSIVE` Prerequisite Chain | `IN_PROGRESS` | `0ec5801` | Gộp nguồn, chống chu trình và đọc đồ thị pass trên môi trường kiểm thử. |
| `M1-CP5` | Exam DNA Analyzer (`exam` ↔ `curr`/`slides`) + `/exam-dna` & `/graph` | `IN_PROGRESS` | `feat/m1-exam-dna` | Đã triển khai; M1/M0 và test tích hợp M2 với PDF fixture pass (`MOCK_AI=true`); chưa merge. |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| 2026-12-05 | 3/30 test M2 fail khi M1 thật được auto-load | Fixture M2 không ingest PDF nhưng kỳ vọng citation/RAG từ stub. | Test M1 tích hợp Chat và Exam Studio pass với PDF đã ingest. Owner M2 bổ sung fixture hoặc override stub đúng lớp test. |
| 2026-12-05 | PDF `FAILED` ở `PARSING_PAGES` trên PostgreSQL | ORM gửi giá trị cho cột sinh tự động `content_tsv`. | M1 chỉ insert cột ghi được; retry cả hai PDF đạt `READY`, có FTS/embedding và truy vấn từ UI. |
