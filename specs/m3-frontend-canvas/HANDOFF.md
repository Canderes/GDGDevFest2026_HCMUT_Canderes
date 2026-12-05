# HANDOFF — M3: Frontend Interactive Canvas UI

- **Module:** `M3 — Frontend Interactive Canvas UI`
- **Owner:** Member 4 + AI
- **Cập nhật lần cuối:** 2026-12-05
- **Nhánh Git đang làm:** `feat/m3-contract-v2-sync`
- **Trạng thái hiện tại:** `IN_REVIEW` (Sẵn sàng PR #1 vào `main` & bật `NEXT_PUBLIC_USE_MOCK=false` ngay khi M0/M1/M2 hoàn thiện Backend)

---

## 1. Đã hoàn thành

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
