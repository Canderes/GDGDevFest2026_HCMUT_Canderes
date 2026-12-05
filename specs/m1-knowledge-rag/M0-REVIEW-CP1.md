# M1-CP1 — Các quyết định và việc cần M0 xử lý trước tích hợp

**Mốc kiểm tra:** `main` tại `82772307053356fd11c3f5bb9e615d4d6cce954e`. **Người duyệt:** M0 (`@TranDinhQuy0801`). **Phạm vi PR:** chỉ ghi yêu cầu, bằng chứng và tiêu chí nghiệm thu, không chỉnh contract, hạ tầng, frontend hay viết code M1. [PR #2](https://github.com/Canderes/GDGDevFest2026_HCMUT_Canderes/pull/2) là bản thiết kế CP1 trước v2.1; các quyết định đã khóa không cần duyệt lại.

## 1. Việc M0 phải chốt — Batch bị từ chối toàn bộ

**Hiện trạng.** `specs/00-shared-contracts.md` §4 (nhóm M1) và `backend/core/contracts.py` đã thống nhất multipart `files` lặp lại, 10 file / 15 MiB / 80 trang, `400` cho batch rỗng hoặc quá số lượng, `202 {items, rejected}` nếu có ít nhất một file được nhận hoặc trùng. Khi không có file nào được nhận, contract nêu `422 VALIDATION_ERROR`, `429 BUDGET_EXCEEDED` và `503 UPSTREAM_AI_ERROR`. `STORAGE_ERROR` đã có trong `BatchRejectCode` nhưng chưa có quy tắc cho lỗi tổng hợp. Cũng chưa có quy tắc ưu tiên khi `rejected` có nhiều nhóm nguyên nhân.

**Vì sao cần chốt.** Hai client xử lý khác nhau giữa lỗi người dùng có thể sửa (đổi file) và lỗi hệ thống (không cần đổi file). Nếu dùng `422` hoặc chọn lỗi của file đầu tiên cho tất cả, UI sẽ hướng dẫn sai và cùng một batch có thể cho status khác chỉ vì người dùng đổi thứ tự file.

**Đề xuất để M0 duyệt hoặc sửa — chưa phải contract:** Nếu có file nhận được hoặc trùng, luôn giữ `202` kể cả một số file có lỗi hạ tầng. Nếu không có file nào được nhận, chọn theo thứ tự dưới đây, **không theo thứ tự file**, và luôn giữ toàn bộ lỗi từng file trong `error.details.rejected`.

| Ca | HTTP / `error.code` đề xuất | Ý nghĩa |
| --- | --- | --- |
| Có ít nhất một `STORAGE_ERROR` | `503 STORAGE_ERROR` | Lỗi backend/lưu trữ; cần M0 duyệt bổ sung mã ở mức envelope hoặc chỉ định mã tương đương. Không giả thành lỗi PDF hay lỗi AI. |
| Không có lỗi storage, có `UPSTREAM_AI_ERROR` | `503 UPSTREAM_AI_ERROR` | Phụ thuộc phân loại tạm lỗi; hướng dẫn thử lại hoặc chọn loại thủ công nếu phù hợp. |
| Không có hai loại trên, có `BUDGET_EXCEEDED` | `429 BUDGET_EXCEEDED` | Không tự retry vòng lặp; chọn loại thủ công nếu vấn đề chỉ nằm ở auto-classify. |
| Chỉ có các lỗi đầu vào (`INVALID_PDF`, `TOO_MANY_PAGES`, `FILE_TOO_LARGE`) | `422 VALIDATION_ERROR` | Yêu cầu thay/nén/tách đúng file bị từ chối. |

**M0 bàn giao:** ghi status/code và thứ tự ưu tiên chính thức trong nhóm M1 của `specs/00-shared-contracts.md`; nếu chọn mã envelope mới, đồng bộ schema/handler chung nếu cần. Xác nhận các ví dụ: (a) tất cả lỗi storage; (b) storage + file quá trang, đảo thứ tự vẫn cùng status; (c) lỗi AI + hết ngân sách; (d) một file hợp lệ + một lỗi storage vẫn `202`. M1 viết test hành vi API sau khi chốt, không tự thay contract.

## 2. Việc M0 chốt với M3 — Quy ước `rejected[].index`

**Hiện trạng.** `frontend/src/services/api-client.ts:490–527` lọc file vượt 15 MiB, giữ vị trí gốc của lỗi cục bộ, gửi danh sách còn lại, rồi ghép lỗi server trực tiếp. Sau khi lọc, chỉ số trong multipart gửi đi có thể khác vị trí trong danh sách người dùng chọn. Tên file không đủ để đối chiếu nếu nhiều tệp cùng tên.

**Đề xuất:** M0 ghi vào contract rằng `index` là **zero-based theo thứ tự multipart mà backend nhận**. M3 giữ bảng ánh xạ từ vị trí trong request về vị trí gốc, rồi đổi lại `index` trước khi hiển thị, cả với `202.rejected` và `error.details.rejected` của `422/429/503`. Khi tất cả file đã bị loại cục bộ, UI báo theo vị trí gốc và không gửi request rỗng. M1 chỉ biết thứ tự request, không cố suy ra thứ tự UI.

**Ca nghiệm thu chung:** Chọn `[file quá 15 MiB, PDF 81 trang, PDF hợp lệ]`. Backend nhận `[PDF 81 trang, PDF hợp lệ]`, trả `202` và lỗi PDF 81 trang có `index: 0`. UI hiển thị lỗi ở vị trí gốc `1`, lỗi quá dung lượng ở vị trí `0`, và file thứ ba được nhận ở trạng thái `UPLOADED`. Thêm một ca tất cả file còn lại bị backend từ chối để kiểm tra ghép lỗi cục bộ với `error.details.rejected`; kiểm thử bằng tệp cùng tên để bảo đảm không ánh xạ theo tên. **M0 chốt quy ước; M3 sửa client/UI; M1 sửa và test API.**

## 3. Việc M0 trực tiếp sửa — Auto-Journal chọn sai lần thi trước

**Tái hiện trên `8277230`, với `MOCK_AI=true` và SQLite:** từ `backend/`, chạy `python -m pytest tests/core/test_core_api.py::test_exam_journal_crud_and_progress_delta -q`. Bộ core: `12 passed, 1 failed`; chạy riêng cũng fail. Sau hai lần thi `6.5 → 8.2`, ghi `9.2` phải trả `scoreDelta = 1.0`, nhưng thực tế trả `2.7`, tương ứng so với `6.5`.

**Bằng chứng nguyên nhân.** Một probe SQLite độc lập chạy `seed_demo_data` xác nhận hai dòng điểm `6.5` và `8.2` có cùng `created_at`. `backend/core/journal_service.py:86–98` chỉ sort `created_at DESC` rồi lấy một dòng, nên không phân biệt được hai dòng cùng mốc giờ. `GET /journals/exam-progress` ở `backend/main.py:662–674` cũng chỉ sort theo `created_at` và cần cùng quy tắc thứ tự.

**Cách xử lý đề xuất:** sửa seed để thứ tự hai lần thi mẫu được biểu diễn bằng mốc thời gian khác nhau; thống nhất cách xác định lần gần nhất giữa Auto-Journal và timeline khi dữ liệu thật có cùng timestamp. Nếu cần trường thứ tự đáng tin cậy hơn, M0 quyết định thiết kế/migration; UUID ngẫu nhiên chỉ có thể giúp thứ tự ổn định, không chứng minh bản ghi nào xảy ra sau. Không đổi expected `1.0` thành `2.7` để làm test xanh. Giữ bộ lọc theo người dùng và môn.

**Tiêu chí nghiệm thu M0:** test tái hiện pass; thêm ca thứ tự đồng thời hoặc test dữ liệu có timestamp bằng nhau theo quy tắc M0 chọn; không lẫn môn/người dùng; timeline và `scoreDelta` dùng cùng quy tắc chọn lần trước. Chạy lại `MOCK_AI=true python -m pytest tests/core -q`; kiểm tra thêm PostgreSQL khi khả dụng. Đây là lỗi nền M0 cần xử lý trước khi báo CI/tích hợp xanh, **không phải lỗi CP1** và không chặn M1 viết phần upload không phụ thuộc quyết định ở mục 1–2.

## 4. Thứ tự bàn giao và tiêu chí đóng

1. **M0:** phản hồi bảng status và quy ước `index`; ghi quyết định vào shared contract và báo M1/M3. Giới hạn upload và PyMuPDF/Pillow đã chốt trên `main`, không đưa lại vào vòng duyệt.
2. **M0:** sửa Auto-Journal trên nhánh M0 và gửi bằng chứng test core chạy lại; không yêu cầu M1 sửa file core.
3. **M1/M3 sau đó:** dùng chung ca nghiệm thu batch; M1 không sửa frontend, M3 không đổi API theo mock. Chỉ xác nhận tích hợp khi test UI → FastAPI → PostgreSQL chạy thật với `MOCK_AI=true`. Docker Engine trên máy kiểm tra hiện chưa kết nối được; phân biệt việc này với trạng thái thực tế của môi trường team/CI.
4. PR này chỉ chuyển yêu cầu tới M0, không đánh dấu CP1 hoàn thành và không thay thế PR #2. Không deploy hay gọi AI thật trong đợt kiểm tra tài liệu.
