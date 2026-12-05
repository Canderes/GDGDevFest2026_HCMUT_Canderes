# CHECKPOINTS — M1: Knowledge, RAG & GraphRAG

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M1-CP1` | Upload lẻ/batch + SHA-256 Dedup + trạng thái `UPLOADED` | `IN_PROGRESS` | — | Code cục bộ, 11 test API pass với SQLite; chưa xác minh PostgreSQL/M3. |
| `M1-CP2` | State Machine + retry + Contextual Chunking + Multimodal Page Fallback + Batch Embeddings | `IN_PROGRESS` | — | Đã triển khai; API mô phỏng lỗi embedding và retry dùng lại chunks pass. |
| `M1-CP3` | Hybrid Search RRF (`pgvector` + FTS `unaccent`) + `/search` endpoint | `IN_PROGRESS` | — | Đã triển khai; test API SQLite và chạy truy vấn SQL bằng PGlite pass. |
| `M1-CP4` | Knowledge Graph Extraction + `WITH RECURSIVE` Prerequisite Chain | `IN_PROGRESS` | — | Đã triển khai; gộp nguồn, chống chu trình và đọc đồ thị pass trên môi trường kiểm thử. |
| `M1-CP5` | Exam DNA Analyzer (`exam` ↔ `curr`/`slides`) + `/exam-dna` & `/graph` | `TODO` | — | Pass toàn bộ test `MOCK_AI=true` |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| *(chưa phát sinh)* | — | — | — |
