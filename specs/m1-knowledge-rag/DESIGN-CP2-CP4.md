# Design Report — M1-CP2 → CP4 (Contract v2.1)

## 1. Mục tiêu
CP2 tiếp nhận tài liệu CP1 ở `UPLOADED`, lập chỉ mục và retry đúng bước. CP3 truy xuất Hybrid RRF có nguồn/file/trang. CP4 trích, hợp nhất và đọc đồ thị tiên quyết. Dùng milestone theo `CHECKPOINTS.md`; **không** phân tích đề thi và ghi trọng số Exam DNA (CP5).

## 2. Phạm vi
Chỉ `backend/modules/knowledge/`, `backend/tests/knowledge/`, `specs/m1-knowledge-rag/`. Dùng chung `VertexGateway`, ORM, adapter lưu trữ, dependencies và interface `KnowledgeServiceProtocol` của M0. Không đổi contract, không thay frontend; phân tách DTO API M3 và DTO service M2 theo kiểu dữ liệu hiện hữu.

## 3. Luồng thuật toán
- CP2: `BackgroundTasks` mở DB session riêng, claim bằng cập nhật điều kiện `UPLOADED`; giữ `failed_step` khi retry để xác định giai đoạn. Đọc PDF từng trang, fallback ảnh JPEG ≤1024px qua gateway lite khi ít chữ/đồ họa, chia đoạn theo trang có contextual prefix. Lưu kết quả parsing trong một transaction, embedding 768 chiều theo lô và ghi theo lô; chỉ embed những chunk còn thiếu. Graph chạy ở bước riêng sau embedding với CP4.
- CP3: PostgreSQL CTE kết hợp vector cosine (HNSW) + FTS `simple`/`immutable_unaccent` (GIN), RRF k=60; trích đoạn có file/trang. SQLite chỉ dùng fallback xếp hạng lexical/vector để chạy local không có PostgreSQL, không thay cho nghiệm thu SQL production.
- CP4: trích graph bằng schema qua gateway lite, chuẩn hóa slug không dấu, gộp node/cạnh và nguồn, giữ ID để không phá Mastery. Khóa bản ghi môn khi ghi graph. Truy vấn đệ quy PostgreSQL đi từ concept về tiên quyết với visited path; SQLite có nhánh local chống chu trình.

## 4. Lỗi và giới hạn
- Trạng thái và điểm dừng lưu DB; lỗi gateway/budget/DB không gắn `READY`. Retry chỉ nhận tài liệu thuộc đúng môn và đang `FAILED`; tranh chấp được kiểm soát bằng cập nhật điều kiện. BackgroundTasks không phải hàng đợi bền qua restart; tác vụ chết giữa một stage chưa có auto recovery.
- Giới hạn dữ liệu/prompt, số node và provenance; đừng để văn bản PDF điều khiển model. Không gọi AI trực tiếp ngoài gateway. Tất cả ca dev dùng `MOCK_AI=true`.

## 5. Kiểm chứng
Ưu tiên một luồng upload → `READY` → tìm theo tiếng Việt và nguồn đúng → graph; một ca embedding lỗi → retry không đọc lại PDF; một ca graph có vòng lặp. Chạy guardrails và loại trừ kiểm chứng production nếu PostgreSQL không khả dụng.
