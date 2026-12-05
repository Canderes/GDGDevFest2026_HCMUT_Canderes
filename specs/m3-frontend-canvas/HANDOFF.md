# HANDOFF — M3: Frontend Interactive Canvas UI

- **Module:** `M3 — Frontend Interactive Canvas UI`
- **Owner:** Member 4 + AI
- **Cập nhật lần cuối:** 2026-12-05
- **Nhánh Git đang làm:** `feat/m3-live-integration-polish`
- **Trạng thái hiện tại:** `IN_REVIEW` (Hoàn tất 3 hạng mục Nhịp 1 M3 theo `specs/01-execution-plan-and-extensibility.md`)

---

## 1. Đã hoàn thành

### Đợt 4 — Live API Polish, Ingestion Polling + `rejected[]` UI, Calendar Edit & Exam Trend Chart (`feat/m3-live-integration-polish`)
- **Nối Live API chịu lỗi & Tự động Polling Ingestion (`workspace-store.tsx`, `lib/live-helpers.ts`):**
  - Chuyển hydration ban đầu & per-course fetches sang `Promise.allSettled` để Frontend không bao giờ sập khi chạy `NEXT_PUBLIC_USE_MOCK=false` lúc M1/M2 đang ghép từng PR.
  - Tự động **polling `GET /api/v1/courses/{id}/documents` mỗi 2.5s** khi có tệp ở trạng thái `UPLOADED | PARSING_PAGES | EMBEDDING_CHUNKS | EXTRACTING_GRAPH`; ngay khi chuyển `READY` sẽ tự động refresh `getCourseGraph` và `getExamDna`.
  - Bổ sung `updateCalendarEvent`, `uploadCourseDocumentBatch`, `retryCourseDocument`, `refreshJournals`, và đồng bộ `updateScheduleStatus` + Auto-Journal khi chạy Live Mode.
- **UI Batch Upload Partial Reject (`rejected[]`), State Machine Progress & Nút Retry (`KnowledgeGraphCanvas.tsx`, `mock-service.ts`):**
  - Chuyển luồng upload folder/nhiều file sang `uploadCourseDocumentBatch(..., "auto")` khớp 100% Contract v2.1 (M1 PR #2).
  - Hiển thị khung **Tệp bị bỏ qua (`rejected[]`)** kèm nhãn mã lỗi (`Quá 15MB`, `Quá 80 trang`, `PDF lỗi`, `Chạm hạn mức`, `AI tạm bận`) và lý do chi tiết; giữ nguyên các file hợp lệ vẫn tải lên bình thường.
  - Hiển thị thanh tiến trình State Machine từng bước (`18% → 40% → 68% → 88% → 100%`), badge `Đã khử trùng lặp` (SHA-256) và nút **Thử lại** (`POST .../retry`) kèm thông báo lỗi khi `status === "FAILED"`.
- **Sửa Sự kiện Lịch (`PATCH /calendar/events/{id}`) & Biểu đồ Tiến độ Exam Journal (`SecondBrainDashboard.tsx`, `ExamStudioView.tsx`):**
  - Thêm nút **Chỉnh sửa (Pencil)** bên cạnh nút Xóa cho mọi sự kiện cục bộ trên Lịch, dùng chung modal Tạo/Sửa gọi `PATCH /api/v1/calendar/events/{id}`.
  - Bổ sung **Biểu đồ SVG Đường Tiến bộ Điểm số (0–10)** có mốc mục tiêu 8.0/10, chấm màu theo mức điểm và điểm từng lần giải ngay trong panel **Exam Journal**; tự sync `getMockExams` & `refreshJournals()` (tránh tạo trùng journal) khi chạy Live Mode.
- **Unit Tests mới (`frontend/src/lib/__tests__/live-helpers.test.ts`):** Tổng **5/5 files, 25/25 Vitest tests PASS**, `typecheck` 0 lỗi, `lint` 0 lỗi, `next build` (`output: "export"`) & `check_guardrails.py --module m3` PASS.

### Đợt 3 — Cập nhật UI & Client theo Contract v2.1 (Core Flow Focus)
- **Đăng ký ban đầu & Context không tag (`AuthLandingView.tsx`, `ProfileConfigView.tsx`):** Thêm tab **Đăng ký ban đầu** tạo tài khoản + `backgroundSummary` + mục journal khởi đầu; bỏ 3 thẻ tag phong cách (`STYLES`) và tag chip yếu điểm, bổ sung **Nhật ký Học tập (`Learning Journal`)** ngay trong Tab Hồ sơ.
- **Lịch chủ động cục bộ + Đồng bộ Google Calendar (`SecondBrainDashboard.tsx`):** Bổ sung modal **Tạo lịch / Sự kiện** (lưu DB riêng độc lập), xóa sự kiện, và nút trạng thái **Đồng bộ Google Calendar** tùy chọn.
- **Exam Progress Journal (`ExamStudioView.tsx`):** Thêm panel **Exam Journal** theo dõi số lần giải, điểm gần nhất, mức tăng/giảm (`scoreDelta`) và form ghi nhật ký rút kinh nghiệm ngay sau khi nộp bài.
- **Tập trung Luồng chính (`RightFeatureDock.tsx`):** Rút gọn thanh Dock về 6 màn hình lõi (tạm ẩn Tab 6 Active Recall & Tab 7 QnA về P2).
- **Đồng bộ Batch Upload với M1 PR #2 (`api-client.ts`):** Lọc riêng file `>15MB` vào `rejected[{ index, filename, code, reason }]`, vẫn gửi các file hợp lệ lên Backend (**22/22 Vitest tests PASS**, lint 0, static export build pass).

### Đợt 1 — Prototype v3.1 (Đã khóa UI 8 màn hình)
- **Màn hình Đăng nhập (`AuthLandingView.tsx`)**, **Top Bar (`TopStatusBar.tsx`)** có Streak Pill kiểu LeetCode & chip User.
- **8 Tabs Second Brain OS:** Tổng quan (`SecondBrainDashboard.tsx`), Lịch & Kế hoạch (`CalendarPlanView.tsx`), Workspace Học tập + Pop-up Quiz 4 câu đóng sách (`StudyWorkspaceView.tsx`), Set Đề Thi AI (`ExamStudioView.tsx`), Database & GraphView (`KnowledgeGraphCanvas.tsx`), Active Recall & Huy hiệu (`FlashcardDeckView.tsx`), QnA kiểu Gemini (`QnaChatbotView.tsx`), Hồ sơ (`ProfileConfigView.tsx`).

### Đợt 2 — Đồng bộ Contract v2, SOTA Reliability & Unit Tests (`feat/m3-contract-v2-sync`)
- **Đồng bộ 100% REST & SSE Contract v2 (`camelCase`):**
  - Mở rộng Zod schemas v2 trong `frontend/src/contracts/api.ts` (`ApiErrorEnvelope`, `AuthLoginResponse`, `CalendarEvent`, `BatchUploadResult`, `ExamPeriod`, `ExamDifficulty`, `GenerateMockExamRequest`, `SubmitMockExamResponse`, `LessonQuizSubmitResponse`, `GamificationSummary`).
  - Tạo barrel `frontend/src/lib/sse-schema.ts` re-export từ `frontend/src/contracts/sse.ts` khớp đường dẫn trong `SPEC.md` & `contract-and-integration-check`.
  - Chuẩn hóa toàn bộ `frontend/src/services/api-client.ts` & `mock-service.ts`: chuyển sạch `snake_case` cũ sang `camelCase` (`topK`, `activeNodeIds`, `brokenCode`, `parserError`, `questionCount`, `followSampleExam`), sửa route `GET /api/v1/flashcards/due?courseId=...`, bổ sung JWT Bearer (`POST /api/v1/auth/login`), batch upload (`<= 10 files`, `<= 15MB/file` theo `ISS-002`), `lessons`, `mock-exams` v2, `gamification`, `calendar/events` & `auto-plan`.
- **Error Handling chuẩn chống crash UI:** Thêm `ApiClientError` + `formatApiErrorMessage` xử lý mượt `429`, `503`, `BUDGET_EXCEEDED`, `UPSTREAM_AI_ERROR`, `UNAUTHORIZED`, lỗi mạng trên toàn bộ views (`AgentChatPanel`, `HitlProposalCard`, `QnaChatbotView`, `KnowledgeGraphCanvas`, `StudyWorkspaceView`, `ExamStudioView`, `FlashcardDeckView`, `workspace-store`).
- **Client-side Image Resizer (`frontend/src/lib/image-resizer.ts`):** Nén ảnh chụp vở viết tay về tối đa `1024px` chiều rộng (JPEG 80%) trước khi gửi Socratic Snap / QnA (theo Luật 04 & SPEC 2.5).
- **Self-Healing Mermaid Helper (`frontend/src/lib/mermaid-helper.ts`):** Tách logic `parse → repair tối đa 1 lần → fallback Step Cards` ra khỏi `SelfHealingMermaid.tsx` và kiểm thử đầy đủ.
- **Bộ Unit Tests & ESLint Config:** Thêm `frontend/vitest.config.ts`, `frontend/.eslintrc.json` và 4 file test (**21/21 tests PASS**: `sse.test.ts`, `mermaid-helper.test.ts`, `image-resizer.test.ts`, `api-client.test.ts`).

---

## 2. Bước tiếp theo cho Phiên làm việc sau
1. Sau khi M0 duyệt và Squash & Merge PR `feat/m3-contract-v2-sync` vào `main`, đồng bộ với nhánh tích hợp Backend M0/M1/M2.
2. Đặt `NEXT_PUBLIC_USE_MOCK=false` trong `frontend/.env.local` và chạy Smoke Test End-to-End (`http://localhost:3000` ↔ `http://localhost:8000`):
   - Login JWT → Upload folder PDF thật → Polling trạng thái `UPLOADED → READY` → Graph Heatmap & Exam DNA thật.
   - Chat Orb SSE + Action-on-Canvas (`HIGHLIGHT_GRAPH_NODES`, `RENDER_MERMAID`, HITL `PROPOSE_SCHEDULE` / `PROPOSE_FLASHCARDS`).
   - Socratic Snap ảnh thật (đã nén `<= 1024px`) → Mock Exam AI + Submit cập nhật Heatmap → FSRS-6 review.

---

## 3. Lưu ý Kỹ thuật / Giả định Quan trọng
- Giao diện Prototype v3.1 đã khóa UI **không bị thay đổi** về bố cục hay thẩm mỹ Frosted Dark Glassmorphism.
- `frontend/src/services/api-client.ts` tự lưu JWT vào `sessionStorage` + bộ nhớ tạm sau `login()` và tự gắn header `Authorization: Bearer <token>` cho mọi request khi chạy Live Mode.
- `multipart/form-data` upload file vẫn giữ khóa field `doc_type`, `file`, `files` (cho M1) và `problemStatement`, `codeText`, `conceptNodeId`, `image` (cho M2 Socratic Snap) khớp `specs/00-shared-contracts.md` v2.

---

## 4. Contract Change Requests gửi M0
- *(Không có yêu cầu thay đổi mới — tất cả các đề xuất đợt 1 đã được M0 hợp nhất vào `specs/00-shared-contracts.md` v2).*
