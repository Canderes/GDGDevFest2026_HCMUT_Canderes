# CHECKPOINTS — M1: Knowledge, RAG & GraphRAG

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M1-CP1` | Upload `slides`/`curr`/`exam` + SHA-256 Dedup + trạng thái `UPLOADED` | `BLOCKED` | — | [Thiết kế](./DESIGN-CP1.md) đã ghi; chờ M0 chốt contract batch và dependency PDF. Chưa viết code. |
| `M1-CP2` | Contextual Chunking + Multimodal Page Fallback + Batch Embeddings | `TODO` | — | Đợi M0-CP3 |
| `M1-CP3` | Hybrid Search RRF (`pgvector` + FTS `unaccent`) + `/search` endpoint | `TODO` | — | Kèm test tiếng Việt có dấu & không dấu |
| `M1-CP4` | Knowledge Graph Extraction + `WITH RECURSIVE` Prerequisite Chain | `TODO` | — | Bắt buộc có test chống chu trình |
| `M1-CP5` | Exam DNA Analyzer (`exam` ↔ `curr`/`slides`) + `/exam-dna` & `/graph` | `TODO` | — | Pass toàn bộ test `MOCK_AI=true` |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| 2026-12-05 | Chưa xác minh được PostgreSQL trên máy dev | Docker Engine không kết nối được | Baseline M0 chạy bằng SQLite với `MOCK_AI=true`; chạy lại tích hợp upload trên PostgreSQL khi môi trường sẵn sàng. |
