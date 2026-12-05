# M1 — Xác minh sau PR #6

Nhánh riêng dựa trên `4ec523b`; không thay đổi PR #6, contract, schema hoặc module khác. Thử nghiệm dùng PostgreSQL local với migrations, storage riêng, `MOCK_AI=true`; không gửi PDF tới Gemini.

| Ưu tiên | Tình huống | Tiêu chí quan sát |
| --- | --- | --- |
| Exam DNA | Slide AVL và Quiz 1 công khai của MIT 6.006; đề dùng `Problem` để đánh số | Mock nhận đúng nhãn câu, đếm từ PDF, trùng nhãn trên cùng trang không đếm lại; không gán hotspot khi graph không có chủ đề khớp. Tách kết quả mock khỏi chất lượng Gemini thật. |
| Upload đồng thời | Hai backend cùng nhận một PDF lần đầu, cùng môn/DB/storage | Hai request `202`, một ID, một cờ `deduplicated`, một bản ghi, một object lưu và một lượt pipeline; đo riêng số lần gọi bộ phân loại khi tên mơ hồ. |
| Gián đoạn | Dừng worker sau khi lưu chunk và claim bước embedding; khởi động worker khác trên cùng DB | Kiểm tra trạng thái và kết quả retry; phân biệt job bị treo qua restart với lỗi thông thường được chuyển `FAILED`. Không tự reset job đang chạy của worker khác. |

## Phạm vi CP5
Mở rộng nhận diện marker `Problem` trong mock và chuẩn hóa cùng cách với phản hồi structured. Bỏ nhãn node thuần số khỏi đối chiếu từ khóa của mock để số trang/điểm không tạo hotspot giả. Không đổi prompt hay quy tắc tính trọng số của chế độ live. Tiếp tục ghi nhận các trường hợp còn thiếu trong handoff.

**Kết quả trên PostgreSQL 16:** cả hai PDF `READY`, báo cáo tính 1 đề. Đối chiếu đủ 9 nhãn và số trang trong file Quiz 1 (1–9 trên các trang 2, 3, 4, 5, 6, 8, 9, 10, 11). Mock không ghép được câu với concept nên báo `Chưa đối chiếu được chủ đề` và không tạo hotspot. Chưa đánh giá độ chính xác của Gemini thật; không phát sinh token.

## Upload đồng thời qua hai worker
Hai tiến trình Uvicorn độc lập nhận cùng PDF lần đầu, cùng môn và PostgreSQL 16, tên `doc1.pdf` / `doc2.pdf`. Cả hai trả `202` và cùng ID, một request có `deduplicated=true`. Đọc lại DB/storage xác nhận một row, một object, một lượt parse và tài liệu `READY`. Hai worker đều đã vào bộ phân loại tên mơ hồ trước khi hàng thắng được commit (2 lần gọi gateway mock). Không gọi lại pipeline, nhưng chưa đảm bảo chỉ gọi bộ phân loại một lần qua nhiều worker. Đã thêm test hồi quy một worker, bảo vệ cả một lượt phân loại và một lượt xử lý. Với nhiều worker, có thể chỉ định loại tài liệu để bỏ qua phân loại mơ hồ.

## Gián đoạn và retry
Ép dừng tiến trình sau khi đã ghi 13 chunk nhưng chưa embedding, rồi dùng tiến trình Uvicorn mới đọc lại cùng DB. Tài liệu vẫn `EMBEDDING_CHUNKS`, 13 chunk còn nguyên và endpoint retry trả `409`: chưa tự khôi phục qua restart. Trong DB thử nghiệm cô lập, sau khi xác nhận tiến trình cũ đã chết, đánh dấu chính tài liệu đó `FAILED` với `failed_step=EMBEDDING_CHUNKS`. API retry trả `202`, tài liệu về `READY` với 13 embeddings, không parse lại PDF.

Không tự reset mọi job ở trạng thái xử lý khi boot: worker khác có thể vẫn đang chạy. Tự khôi phục an toàn qua nhiều worker cần thiết kế lease/heartbeat có phối hợp M0 (chủ schema/vòng đời app). Phép phục hồi có giám sát trên DB thử nghiệm không phải tính năng production.

**Kiểm tra cuối:** `MOCK_AI=true pytest tests/knowledge tests/core -q` → `35 passed, 6 warnings in 20.23s`. Pyright M1 → 0 lỗi.
