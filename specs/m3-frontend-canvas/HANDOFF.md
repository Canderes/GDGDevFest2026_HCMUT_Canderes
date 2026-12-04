# HANDOFF — M3: Frontend Interactive Canvas UI

- **Module:** `M3 — Frontend Interactive Canvas UI`
- **Owner:** Member 4 + AI (Prototype v3 — Team-Restructured Second Brain OS)
- **Cập nhật lần cuối:** 2026-12-05
- **Nhánh Git đang làm:** Prototype v3 trong `frontend/`
- **Trạng thái hiện tại:** `PROTOTYPE_V3_READY`

## 1. Đã hoàn thành (Tái cấu trúc v3 theo thảo luận của cả Team)
- **Màn hình Đăng nhập sinh động (`AuthLandingView.tsx`):** Ambient floating orbs, neural graph SVG, đăng nhập nhanh bằng tài khoản sinh viên / Google, có nút đăng xuất trong menu User để demo lại bất kỳ lúc nào.
- **Top Bar chuẩn Wireframe 1 (`TopStatusBar.tsx`):** `Canderes.` bên trái; **Streak Pill kiểu LeetCode** (chỉ bung lịch 28 ngày nhỏ khi bấm vào) đặt cạnh chip **User** ở góc trên phải.
- **Tab 1 — Tổng quan (`SecondBrainDashboard.tsx`):** Lời chào giữa màn hình; **Lịch cỡ lớn** bên trái kèm danh sách **Sự kiện sắp tới trên trường** bên dưới (scroll); cột **Progress tổng thể** vòng tròn bên phải link thẳng sang Tab 2.
- **Tab 2 — Lịch & Kế hoạch (`CalendarPlanView.tsx`):** Cột trái là **bảng từng môn**, cột phải là **bộ lọc (`All` / từng môn)** + danh sách **Tasks** (bấm vào mở thẳng Tab 3 Workspace) + thanh trạng thái **Hoàn thành** ở cuối.
- **Tab 3 — Workspace Học tập (`StudyWorkspaceView.tsx`):** Đã bỏ thanh chọn 3 phong cách, **tích hợp trọn vẹn cả 3 góc nhìn (Lý thuyết cốt lõi + Trực quan & Ví dụ + Thực chiến Đề thi)** vào 1 bài giảng liền mạch; khi bấm xác nhận đã học xong, **Quiz 4 câu bật lên dạng Pop-up đóng sách (che kín nền lý thuyết)** để kiểm tra độ hiểu thực sự rồi mới mở nút sang Concept tiếp theo.
- **Tab 4 — Set Đề Thi AI (`ExamStudioView.tsx`):** Tab mới nằm ngay sau Workspace — chia rõ từng **Môn học** và phân loại **Đề Giữa kỳ / Đề Cuối kỳ**; tích hợp bảng cài đặt AI (mặc định bật **Bám sát đề mẫu**, tùy chỉnh dung lượng số câu/thời lượng & 4 mức độ khó) + trình làm bài có đồng hồ đếm ngược.
- **Tab 5 — Database & Bản đồ Tri thức (`KnowledgeGraphCanvas.tsx`):** Hỗ trợ **Tải nguyên Thư mục (`webkitdirectory`) & nhiều file cùng lúc**, tự động nhận diện phân loại **Bài giảng / Đề thi / Đề cương** (`autoDetectDocType`) và cập nhật trực tiếp node + trọng số đề thi trên Graph.
- **Tab 6 — Ôn tập Chủ động (`FlashcardDeckView.tsx`):** Nhiệm vụ Active Recall mỗi ngày + Huy hiệu chuỗi học + nút chuyển nhanh sang Tab 4 Set Đề Thi.
- **Tab 7 — QnA kiểu Gemini (`QnaChatbotView.tsx`)** & **Tab 8 — Hồ sơ (`ProfileConfigView.tsx`)**.

## 2. Contract Change Requests gửi M0 (Khi bắt đầu triển khai Backend M1 & M2)
- **M1:** Hỗ trợ nhận batch upload từ folder (`POST /api/v1/courses/{course_id}/documents/batch`) có cờ `doc_type="auto"` để backend phân loại tự động `slides` / `curr` / `exam`.
- **M2:**
  - `POST /api/v1/schedules/{schedule_id}/lesson-units` → Sinh bài giảng tổng hợp 3 phần + đúng 4 câu quiz đóng sách mỗi concept.
  - Mở rộng `POST /api/v1/courses/{course_id}/mock-exams/generate` hỗ trợ thêm `period: "midterm"|"final"`, `difficulty: "basic"|"sample_match"|"hard"|"weak_focus"`, `follow_sample_exam: boolean`, `num_questions: int`.
  - `GET /api/v1/gamification/badges` → Trạng thái Streak, Daily Active Recall và danh sách Huy hiệu.
