# Design Report — M1-CP1: Tiếp nhận học liệu

## 1. Mục tiêu & milestone

Nhận PDF lẻ hoặc batch của một môn, xác thực quyền truy cập, phân loại, lưu file và metadata, chống trùng cùng môn. Mốc gốc: `main` tại `c4cf70a`; người phụ trách M1 đã duyệt hướng tiếp cận, nhưng **chưa được triển khai code** cho tới khi M0 chốt các mục trong `HANDOFF.md` → Contract Change Requests. `specs/00-shared-contracts.md` v2 vẫn là nguồn chính cho API. File mới ở `UPLOADED`, không phải `READY`. CP2 kế thừa `document_id`, `storage_uri`, loại tài liệu, số trang và trạng thái; OCR, embedding, retry theo bước, search, graph và Exam DNA không thuộc CP1.

## 2. Phạm vi file

- Dự kiến tạo `backend/modules/knowledge/router.py` (upload lẻ, batch, list), `ingestion.py` (điều phối), `pdf_validation.py` (kiểm tra PDF/phân loại) và `schemas.py` (DTO sau khi chốt); `backend/tests/knowledge/test_upload.py` và `test_ingestion.py`.
- Tài liệu: file này, `HANDOFF.md` và `CHECKPOINTS.md` trong `specs/m1-knowledge-rag/`.
- Dùng router auto-mount, xác thực, DB session, `StorageAdapterProtocol`, `VertexGateway` và ORM của M0. Không sửa core, migration, manifests chung, frontend hay shared contract. Không tạo lớp public `KnowledgeService` chưa đủ interface ở CP1, để không thay stub mà M2 đang dùng.

## 3. Luồng thiết kế đề xuất

1. Upload lẻ dùng multipart `file`; batch dùng `files[]` và `doc_type`. Kiểm tra quyền với người dùng do backend xác thực và quyền sở hữu `course_id` trước khi lưu/gọi AI. Kiểm tra số lượng trước mọi tác động nghiệp vụ. Không dựa vào backend để ngăn trình duyệt truyền byte; M3 có thể lọc dung lượng sớm.
2. Đọc theo từng khối nhỏ, cộng byte và tính SHA-256; dừng xử lý phần ứng dụng khi vượt ngưỡng, không mở PDF quá cỡ. Đề xuất thống nhất 15 MB là `15 * 1024 * 1024` bytes như bản nháp M3; áp dụng tối đa 80 trang (đếm cấu trúc PDF, không OCR); đúng giới hạn thì hợp lệ nếu thỏa các điều kiện khác. Không dùng tên file của người dùng làm storage key.
3. Chống trùng theo `(course_id, sha256_hash)` trước phân loại. Khóa theo cặp khóa này trong một process và kiểm tra lại trong khóa; constraint DB `uq_documents_course_sha256` là lớp bảo vệ cuối. Trong cấu hình demo một process, hai upload cùng nội dung chỉ cho phép request thắng gọi phân loại. Nhiều worker/instance vẫn phải không trùng bản ghi nhưng có thể gọi AI lặp; muốn bảo đảm không gọi lặp ở cấu hình đó cần phối hợp thêm ở DB hoặc cơ chế khóa chung, ngoài CP1.
4. Nếu chọn loại tường minh hoặc tên file đủ rõ, không gọi AI. Nếu `auto` và tên mơ hồ, đọc trang đầu sau khi PDF hợp lệ; gọi `VertexGateway.generate_text` với `module="m1"`, `task_tier="lite"`, `max_output_tokens=32`, kiểm tra đầu ra chỉ thuộc `slides|curr|exam`. Coi nội dung PDF là dữ liệu không tin cậy, phân cách khỏi chỉ dẫn. Không mở transaction ghi trong khi chờ AI.
5. Xử lý từng file một vì adapter nhận `bytes` của cả file. Lưu bằng key do backend tạo rồi ghi metadata `UPLOADED`; nếu DB từ chối sau khi lưu, dọn object của chính request, không xóa object của request thắng. Với lỗi commit chưa biết kết quả, đối soát trước khi xóa. Bản trùng trả ID/trạng thái hiện có cùng `deduplicated: true`; không xử lý lại. Chưa tuyên bố chạy streaming xuyên suốt hay lưu bền trên Cloud Run: factory M0 hiện chỉ có backend local. Đề xuất batch dùng `items` và `rejected` tương thích bản nháp M3; xem quyết định đang chờ trong handoff.

## 4. Ca biên & xử lý lỗi

- Rỗng hoặc quá 10 file: lỗi cả request; không chấp nhận 10 file đầu. Trong batch hợp lệ về số lượng, chỉ từ chối file vượt byte/trang, PDF hỏng hoặc PDF khóa không đọc được; tiếp tục các file khác. File bị từ chối không tạo `Document`, không gọi AI và không dùng trạng thái `FAILED` dành cho ingestion.
- Nếu gateway timeout, `429`, `503`, `BUDGET_EXCEEDED` hoặc trả sai loại: không đoán thành slide; báo lý do an toàn để người dùng chọn loại rồi gửi lại. Không tự retry thêm ngoài cơ chế gateway.
- File lưu lỗi hoặc ghi metadata lỗi: không trả thành công, dọn file tạm/object của request nếu an toàn. Mất tiến trình giữa ghi file và DB có thể để lại object mồ côi; ghi nhận giới hạn này, không hứa hai hệ thống commit nguyên tử.

## 5. Kế hoạch kiểm thử (`MOCK_AI=true`)

1. Test API multipart cho upload lẻ và list: xác thực/quyền môn, trạng thái `UPLOADED`, thiếu file, tên file và loại rõ không gọi AI; `auto` mơ hồ chỉ qua gateway mock.
2. Test ngưỡng đúng và vượt: 10/11 file, ngưỡng byte chính xác/cộng 1 byte, 80/81 trang; batch trộn file hợp lệ và bị từ chối. Không có storage/DB/gateway side effect đối với file bị từ chối.
3. Test file đổi tên/trùng đồng thời/cùng nội dung khác môn: cùng môn có một bản ghi và một object, bản lặp không gọi AI; khác môn lưu độc lập. Chạy bài đồng thời trên PostgreSQL thật trước khi xác nhận khả năng tích hợp.
4. Test PDF hỏng hoặc bị khóa, timeout/budget từ gateway, lỗi lưu file, lỗi ghi DB; không có bản ghi thành công trỏ tới object thiếu và không xóa object của request khác.
5. Đo p50/p95 end-to-end và thời gian từ lúc ứng dụng nhận hết request đến response, RAM đỉnh và disk tạm với file lẻ/batch đầy; chạy riêng nhánh trùng, nhánh rõ loại và nhánh AI mock. Không dùng độ trễ mock làm ước tính live. Chưa có benchmark CP1; đo sau khi có implementation.
