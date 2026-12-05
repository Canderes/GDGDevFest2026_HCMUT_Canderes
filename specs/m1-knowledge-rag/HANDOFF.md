# HANDOFF — M1: Knowledge Ingestion, Hybrid RAG, GraphRAG & Exam DNA

- **Module:** `M1 — Knowledge, RAG & GraphRAG`
- **Owner:** Member 2 + AI
- **Nhánh Git:** `feat/m1-cp1-upload` (`0ec5801`, CP1–CP4) đã push để tích hợp; `feat/m1-exam-dna` gồm CP1–CP5, dựa trên `main` tại `eadf583` khi kiểm thử.
- **Trạng thái hiện tại:** CP1–CP5 đã triển khai, chưa merge. Đã chạy smoke test với PostgreSQL Docker và UI; Gemini vẫn ở chế độ mock. Bản sửa `content_tsv` nằm trên nhánh CP1–CP5.

## 1. Đã hoàn thành
- Đã chốt đặc tả kỹ thuật tại [SPEC.md](./SPEC.md) và hợp đồng DB/API tại [../00-shared-contracts.md](../00-shared-contracts.md).
- Đã triển khai upload lẻ, batch và danh sách tài liệu theo [Design Report CP1](./DESIGN-CP1.md): phân quyền theo môn, giới hạn file/trang, auto-classify qua Gateway khi cần, SHA-256 dedup và lưu trạng thái `UPLOADED`.
- `MOCK_AI=true`: 11 test API pass trên SQLite và storage tạm. Kiểm tra các ca batch 0/11 tệp, file vượt dung lượng/số trang, chỉ số multipart, nhận một phần, dedup và thứ tự lỗi khi từ chối tất cả.
- [CP2–CP4](./DESIGN-CP2-CP4.md): Upload kích hoạt xử lý nền, đọc PDF từng trang và dùng JPEG fallback; chunk lưu trích dẫn theo trang; embedding theo lô 768 chiều và retry đúng bước. `/search` có Hybrid RRF, `/graph` trả graph và Mastery của người dùng, `KnowledgeService` cung cấp truy vấn tiên quyết chống chu trình.
- Kiểm chứng `MOCK_AI=true`: 28 test M0 + M1 chạy với SQLite; SQL PostgreSQL RRF và recursive CTE chạy qua PGlite/pgvector/unaccent trên schema tối thiểu. Đây không phải kiểm chứng Docker, driver asyncpg, Alembic hoặc mô hình thật.
- [CP5](./DESIGN-CP5.md): Đối chiếu đề PDF với graph, lưu báo cáo theo môn và xuất `GET /exam-dna`; `/graph` trả trọng số/hotspot đã tính. Nếu đề vào trước graph thì phân tích bù khi có slide/đề cương. Không trả đề hay nguồn giả lúc thiếu dữ liệu.
- Kiểm chứng CP5: `MOCK_AI=true pytest tests/knowledge tests/core` → 33 pass, gồm luồng PDF → M2 Chat trích dẫn file/trang thực của fixture và M2 Exam Studio dùng Exam DNA. Pyright M1 sạch.
- Smoke test cục bộ trên PostgreSQL 16 + Alembic + FastAPI + Next.js (`NEXT_PUBLIC_USE_MOCK=false`, `MOCK_AI=true`): upload slide AVL và Quiz 1 của MIT 6.006 vào một môn thử riêng, tái hiện lỗi ORM ghi vào cột sinh tự động `content_tsv`. Sau khi đổi sang bulk insert chỉ các trường ghi được, retry cho cả hai file đạt `READY`; PostgreSQL có đủ FTS/embedding cho 13 chunk slide và 21 chunk đề. Tra cứu `AVL` trên UI hiện đúng slide trang 1 và đề trang 5; PDF hỏng trả `422 INVALID_PDF`.

## 2. Việc cần làm tiếp theo
1. M2 chọn override `get_knowledge_service` bằng stub trong test cô lập, hoặc ingest PDF fixture trong test tích hợp đòi citation/RAG. Ba ca cũ không còn nhận dữ liệu stub khi M1 được auto-load; xem Checkpoints. Không cần sửa hành vi trả nguồn của M1.
2. Chạy lại Exam DNA với Gemini khi nhóm duyệt ngân sách. Nhánh follow-up đã nhận đủ 9 câu của Quiz 1 dạng `Problem`, nhưng mock không ghép được chủ đề và không tạo hotspot. Xem [kết quả smoke](./VERIFICATION-FOLLOWUP.md).
3. Đã kiểm tra upload trùng với hai worker PostgreSQL: một tài liệu/chạy parse, có thể hai lần phân loại nếu tên mơ hồ. Đã tái hiện job kẹt khi worker bị dừng; nếu ưu tiên tự khôi phục qua restart, thống nhất cơ chế lease/heartbeat với M0 trước khi sửa contract/schema.

## 3. Lưu ý tích hợp cho phiên sau
- Không sửa trực tiếp các bảng Nhóm C (của M2); chỉ ghi vào `documents`, `document_chunks`, `concept_nodes`, `concept_edges`, `exam_dna_reports`.
- Mọi hàm trong `backend/modules/knowledge/service.py` phải khớp chữ ký đã công bố để M2 import không lỗi.
- Upload trả `UPLOADED` trước khi bắt đầu background task. FastAPI `BackgroundTasks` không tự khôi phục công việc đang chạy qua restart; adapter vẫn ghi từng file dưới dạng bytes, không phải upload streaming đầu cuối.
- Phân tích bù cho đề đã `READY` được thử lại khi ingest slide/đề cương tiếp theo nếu lỗi. Đề đã phân tích được cache; bổ sung graph không tự chạy lại toàn bộ cache.

## 4. Contract Change Requests gửi M0
- *(Không có)*
