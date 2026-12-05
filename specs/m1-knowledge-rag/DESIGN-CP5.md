# Design Report — M1-CP5: Exam DNA

## 1. Mục tiêu
Sau khi lập chỉ mục đề cũ, đối chiếu câu hỏi với concept của cùng môn; lưu báo cáo, trọng số và hotspot thật cho M2/M3. Giữ hành vi upload/dedup CP1–CP4 và contract v2.1.

## 2. Phạm vi
`backend/modules/knowledge/{exam_dna,pipeline,router,schemas,service}.py`, test M1, tài liệu M1. Dùng `exam_dna_reports.summary_json` hiện hữu cho cache nội bộ và báo cáo; không sửa DB schema, frontend hay M0/M2.

## 3. Luồng và thuật toán
Phân tích các đoạn theo lô qua `VertexGateway` tier lite với `ExamDnaSchema`; chỉ giữ câu có trang trong lô và concept key thuộc graph môn. Gộp định danh câu hỏi theo đề/trang/tham chiếu, tránh đếm lặp do chunk overlap. Cache từng đề theo document ID và tính lại báo cáo toàn môn khi có đề mới; chia đều điểm tần suất khi một câu liên quan nhiều concept. Hotspot là nhóm trọng số cao nhất, tối đa làm tròn lên 25% số concept hiện có và không đánh dấu node trọng số 0. Báo cáo HTTP theo schema M3; service M2 chỉ trả dữ liệu tổng hợp, không xuất cache phân tích.

## 4. Ca biên
Đề đến trước đồ thị vẫn `READY` cho RAG; bổ sung phân tích khi slide/đề cương tạo graph. Lỗi AI khi phân tích đề đang xử lý giữ điểm dừng `EXTRACTING_GRAPH` để retry, không ghi báo cáo dở. Lỗi backfill không làm slide đã lập chỉ mục thành `FAILED`. Giữ khóa cục bộ và khóa course row khi hợp nhất báo cáo, không giữ transaction ghi trong lúc gọi model. Khi chưa có báo cáo, HTTP trả thống kê rỗng và M2 nhận `None`, không dựng dữ liệu giả.

## 5. Kiểm chứng
Upload đề trước tài liệu, rồi thêm slide và một đề nữa; kiểm tra số đề, trọng số/hotspot, phần trăm và nguồn dữ liệu. Kiểm tra dedup không gọi lại model; kiểm tra lỗi/gọi lại nếu vượt giai đoạn hoặc gateway lỗi. Dùng SQLite + `MOCK_AI=true` và ghi rõ mọi giới hạn tích hợp.
