# SPEC — M1: Knowledge Ingestion, Hybrid RAG, GraphRAG & Exam DNA

- **Owner:** Member 2 + AI
- **Exclusive Write Scope:** `backend/modules/knowledge/`, `backend/tests/knowledge/`, `specs/m1-knowledge-rag/`
- **Dependencies:** `backend/core/vertex_gateway.py`, `backend/core/contracts.py`, `backend/core/storage.py` (M0), `pymupdf` (`<1.26.0`), `Pillow`, DB tables Nhóm B (`specs/00-shared-contracts.md` v2.1)
- **Master Plan & Extensibility:** [specs/01-execution-plan-and-extensibility.md](../01-execution-plan-and-extensibility.md)

> **Quyền Mở rộng Hiệu suất:** M1 Agent được tự do tách cấu trúc file nội bộ, tối ưu chunking, streaming upload, batch embedding, SQL CTE indexing hoặc caching cục bộ trong `backend/modules/knowledge/` để tăng tốc độ & độ chính xác, miễn giữ đúng Contract v2.1 và gọi Google AI qua `VertexGateway`.

---

## 1. Mục tiêu Module
Biến 3 loại học liệu thô của sinh viên (`slides`, `curr`, `exam`) thành **Kho tri thức Hybrid RAG siêu chính xác**, **Đồ thị tri thức có cạnh tiên quyết (`graphView`)** và **Báo cáo trọng tâm đề thi (`Exam DNA Analyzer`)** — chạy trọn trong PostgreSQL với chi phí AI tối thiểu.

## 2. Yêu cầu Kỹ thuật Chi tiết

### 2.1. Upload (File lẻ & Folder Batch — Đã chốt PR #2), Auto-Classify & SHA-256 Deduplication
- `POST /api/v1/courses/{course_id}/documents` (field `file`, `doc_type`) và `POST /api/v1/courses/{course_id}/documents/batch` (field **`files`** lặp lại chuẩn FastAPI `File(...)`, KHÔNG dùng literal `files[]`; `doc_type=auto|slides|curr|exam`).
- **Hằng số khóa chung từ `backend/core/contracts.py`:** `MAX_BATCH_UPLOAD_FILES = 10`, `MAX_UPLOAD_FILE_BYTES = 15 * 1024 * 1024` (15 MiB), `MAX_PDF_PAGES = 80` (đếm trang PDF bằng `pymupdf` không cần OCR; đúng bằng ngưỡng là hợp lệ).
- **Hành vi batch:** rỗng hoặc `>10` file → `400 VALIDATION_ERROR`; có `>=1` file hợp lệ/trùng → `202 Accepted` với `{items, rejected: [{index, filename, code, reason}]}`; tất cả bị từ chối → `422 / 429 / 503` kèm `details.rejected`.
- **Tự nhận diện loại tài liệu (`doc_type="auto"`):**
  - Tầng 1 (\$0 AI): Heuristic tên file (`exam|dethi|giuaky|cuoiky|midterm|final|gk|ck` → `exam`; `decuong|syllabus|curr|outline` → `curr`; mặc định → `slides`).
  - Tầng 2 (chỉ khi tên file mơ hồ như `doc1.pdf`): Đọc trang đầu bằng `pymupdf` và phân loại nhanh bằng `flash-lite` (`max_output_tokens=32`).
- Lưu file qua `StorageAdapterProtocol` của M0 (`get_storage_adapter()`, mặc định Local FS cho kiểm thử Localhost; mở rộng R2/GCS khi deploy).
- Tính **SHA-256 hash** trước khi xử lý: trùng hash trong cùng `course_id` → trả ngay `deduplicated: true` (0 AI call).

### 2.2. Async Ingestion Pipeline State Machine
- Chạy nền qua FastAPI `BackgroundTasks` theo trạng thái lưu trong DB:
  `UPLOADED` → `PARSING_PAGES` → `EMBEDDING_CHUNKS` → `EXTRACTING_GRAPH` → `READY` (hoặc `FAILED` kèm `failed_step`).
- Hỗ trợ endpoint `POST .../documents/{doc_id}/retry` chạy tiếp từ đúng `failed_step`.
- **Page-Aware Multimodal Parsing:** Trích text từng trang PDF bằng `pymupdf` (`fitz`); với trang scan / chứa nhiều biểu đồ-công thức (text quá ít), nén ảnh trang (max width `1024px`) rồi gọi `VertexGateway.generate_multimodal(..., task_tier="lite")` để mô tả chính xác công thức & sơ đồ.

### 2.3. Contextual Retrieval & Hybrid Search RRF
- Trước khi embed, gắn `contextual_prefix`: `[Môn: {course} | File: {filename} | Trang {page} | Mục: {section}]`.
- Gọi `VertexGateway.embed_texts(..., task_type="RETRIEVAL_DOCUMENT", output_dim=768)` theo batch (tiết kiệm request).
- Truy vấn `POST /api/v1/courses/{course_id}/search` & `KnowledgeService.hybrid_search(...)` dùng đúng câu SQL CTE kết hợp **`pgvector` HNSW** và **`tsvector` (`simple` + `unaccent`)** qua **Reciprocal Rank Fusion ($k=60$)**.
- Luôn trả kèm `source_file`, `page_number`, `rrf_score` và `snippet`.

### 2.4. Knowledge Graph Extraction & Prerequisite Traversal (`graphView`)
- Từ `curr` + `slides`, gọi `VertexGateway.generate_text(..., task_tier="lite", response_schema=CourseGraphSchema)` trích xuất danh sách `concept_nodes` (15–40 node trọng tâm/môn, tránh đồ thị quá rối) và `concept_edges` (`PREREQUISITE`, `PART_OF`, `RELATED`).
- Chuẩn hóa `concept_key` dạng slug không dấu để hợp nhất node trùng khi upload nhiều slide cùng môn.
- Viết hàm `KnowledgeService.get_prerequisite_chain(course_id, concept_node_id, max_depth=4)` dùng `WITH RECURSIVE` trên PostgreSQL (chống chu trình bằng mảng `visited_path`).

### 2.5. Exam DNA Analyzer (`exam` ↔ `curr`/`slides`)
- Khi có tài liệu `doc_type='exam'` mới được ingest, tự động chạy tác vụ đối chiếu câu hỏi đề thi với danh sách `concept_nodes` hiện có của môn học (`response_schema=ExamDnaSchema`).
- Cập nhật `exam_weight (0.0–1.0)` và `is_exam_hotspot (True nếu top 25% trọng số)` vào `concept_nodes`, đồng thời lưu báo cáo tổng hợp vào `exam_dna_reports`.

## 3. Public Interface bắt buộc xuất ra cho M2
File `backend/modules/knowledge/service.py` phải cung cấp ổn định 4 hàm đã quy định trong `specs/00-shared-contracts.md`:
1. `hybrid_search(course_id, query, top_k=6)`
2. `get_course_graph(course_id)`
3. `get_prerequisite_chain(course_id, concept_node_id, max_depth=4)`
4. `get_exam_dna(course_id)`

## 4. Tiêu chí Nghiệm thu (Acceptance Criteria)
- [ ] Upload file trùng SHA-256 không tạo bản sao và gọi 0 request AI.
- [ ] Hybrid Search RRF tìm đúng cả truy vấn tiếng Việt có dấu, không dấu (`unaccent`) lẫn thuật ngữ/mã công thức chính xác.
- [ ] `get_prerequisite_chain` xử lý được đồ thị có chu trình mà không bị lặp vô hạn.
- [ ] Exam DNA Analyzer cập nhật đúng `exam_weight` & `is_exam_hotspot` trên `concept_nodes`.
- [ ] Toàn bộ test trong `backend/tests/knowledge/` pass 100% với `MOCK_AI=true`.
