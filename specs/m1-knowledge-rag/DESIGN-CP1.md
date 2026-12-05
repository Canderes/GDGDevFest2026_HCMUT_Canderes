# Design Report — M1-CP1: Tiếp nhận học liệu

## 1. Mục tiêu & milestone

Nền `main` tại `debc6e4`; áp dụng `specs/00-shared-contracts.md` v2.1, thay cho đề xuất v2 trong PR #2. Bước đầu: upload PDF lẻ, kiểm tra quyền, lưu file/metadata, GET danh sách để thấy `UPLOADED`. Bước kế tiếp: batch, kiểm thử giới hạn và lỗi; xác minh CP1 trước CP2. CP2 nhận `document_id`, `storage_uri`, `doc_type`, số trang và trạng thái; chưa OCR, embed, retry ingestion, search, graph hay Exam DNA.

## 2. Phạm vi file

- `backend/modules/knowledge/{router,ingestion,pdf_validation,schemas}.py` và test trong `backend/tests/knowledge/`.
- Tài liệu trong `specs/m1-knowledge-rag/` (`DESIGN-CP1.md`, `HANDOFF.md`, `CHECKPOINTS.md`).
- Dùng auto-mount và dependencies M0. Không sửa core, manifests, migration, frontend hay shared contract. Không tạo `KnowledgeService` chưa đầy đủ để giữ stub cho M2. Nhánh implementation riêng từ `debc6e4`, giữ nguyên nhánh/PR tài liệu đã publish.

## 3. Luồng, hợp đồng và hiệu suất

- Kiểm tra quyền theo chủ môn trước khi đọc, phân loại hoặc lưu file. Multipart lẻ `file`; batch `files` lặp lại, `doc_type`. Đọc theo khối, băm SHA-256, giới hạn 15 MiB và đếm tối đa 80 trang qua PyMuPDF; đúng ngưỡng là hợp lệ. Dùng hằng số chung. Không lấy tên file làm storage key.
- Chống trùng `(course_id, sha256_hash)` trước AI; dùng khóa cục bộ theo cặp này để tuần tự hóa bản trùng trong một process và UNIQUE DB làm lớp bảo vệ cuối. Không hứa chặn hai lượt AI trên các worker khác nhau. Dùng UUID do backend tạo cho file mới để không xóa nhầm file thắng một race. Lưu tuần tự từng file qua adapter bytes của M0; đây không phải streaming đầu cuối.
- Loại được chọn rõ hoặc nhận ra qua tên thì không gọi AI. Tên mơ hồ mới đọc trang đầu, coi nội dung là dữ liệu không tin cậy, gọi `VertexGateway.generate_text` tier `lite`, giới hạn 32 output tokens, module `m1`; đầu ra chỉ `slides|curr|exam`. Không giữ transaction DB khi chờ AI. Chỉ báo nhận khi cả file và metadata được lưu; trùng trả bản ghi cũ với `deduplicated: true`.

## 4. Ca biên & lỗi

- Batch 0 hoặc >10 → `400 VALIDATION_ERROR`. Nếu còn file hợp lệ/trùng: `202 {items,rejected}`. `index` tính từ 0 theo multipart backend nhận, M3 chịu trách nhiệm remap về danh sách gốc.
- Nếu bị từ chối tất cả: `503 STORAGE_ERROR` > `503 UPSTREAM_AI_ERROR` > `429 BUDGET_EXCEEDED` > `422 VALIDATION_ERROR`, kèm toàn bộ `error.details.rejected`. File đầu vào bị từ chối không lưu hay gọi AI. Không tự đoán là slide khi gateway lỗi.
- DB lỗi sau lưu: rollback và dọn object riêng của request khi chắc chắn không có commit thành công; khi không biết kết quả commit, đối soát DB trước khi xóa hoặc giữ object để kiểm tra. Không hứa giao dịch nguyên tử xuyên DB/storage.

## 5. Kiểm thử theo thứ tự (`MOCK_AI=true`)

1. Upload lẻ → `202` + `UPLOADED`; GET chỉ hiển thị môn của đúng người; file đổi tên trả cùng ID; kiểm tra file không phải PDF.
2. Batch: 0/10/11 file, 15 MiB và +1 byte, 80/81 trang; batch hỗn hợp; all-rejected theo thứ tự ưu tiên; storage lỗi; upload đồng thời cùng nội dung.
3. Guardrails, test core và M1, PostgreSQL thật cho race, rồi kiểm tra phối hợp M3 (file quá cỡ + 81 trang + hợp lệ). Dừng khi lỗi và báo người phụ trách trước khi tiếp tục. Chưa đo benchmark; ghi nhận RAM/disk tạm và latency p50/p95 khi có môi trường tích hợp.
