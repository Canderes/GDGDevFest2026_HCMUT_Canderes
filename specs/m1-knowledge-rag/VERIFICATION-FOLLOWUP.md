# M1 — Xác minh sau PR #6

Nhánh riêng dựa trên `4ec523b`; không thay đổi PR #6, contract, schema hoặc module khác. Thử nghiệm dùng PostgreSQL local với migrations, storage riêng, `MOCK_AI=true`; không gửi PDF tới Gemini.

| Ưu tiên | Tình huống | Tiêu chí quan sát |
| --- | --- | --- |
| Exam DNA | Slide AVL và Quiz 1 công khai của MIT 6.006; đề dùng `Problem` để đánh số | Mock nhận đúng nhãn câu, đếm từ PDF, trùng nhãn trên cùng trang không đếm lại; không gán hotspot khi graph không có chủ đề khớp. Tách kết quả mock khỏi chất lượng Gemini thật. |
| Upload đồng thời | Hai backend cùng nhận một PDF lần đầu, cùng môn/DB/storage | Hai request `202`, một ID, một cờ `deduplicated`, một bản ghi, một object lưu và một lượt pipeline; đo riêng số lần gọi bộ phân loại khi tên mơ hồ. |
| Gián đoạn | Dừng worker sau khi lưu chunk và claim bước embedding; khởi động worker khác trên cùng DB | Kiểm tra trạng thái và kết quả retry; phân biệt job bị treo qua restart với lỗi thông thường được chuyển `FAILED`. Không tự reset job đang chạy của worker khác. |

## Phạm vi CP5
Mở rộng nhận diện marker `Problem` trong mock và chuẩn hóa cùng cách với phản hồi structured. Bỏ nhãn node thuần số khỏi đối chiếu từ khóa của mock để số trang/điểm không tạo hotspot giả. Không đổi prompt hay quy tắc tính trọng số của chế độ live. Tiếp tục ghi nhận các trường hợp còn thiếu trong handoff.

**Kết quả trên PostgreSQL 16:** cả hai PDF `READY`, báo cáo tính 1 đề. Đối chiếu đủ 9 nhãn và số trang trong file Quiz 1 (1–9 trên các trang 2, 3, 4, 5, 6, 8, 9, 10, 11). Mock không ghép được câu với concept nên báo `Chưa đối chiếu được chủ đề` và không tạo hotspot. Chưa đánh giá độ chính xác của Gemini thật; không phát sinh token. `pytest tests/knowledge tests/core`: 34 pass; Pyright: 0 lỗi.
