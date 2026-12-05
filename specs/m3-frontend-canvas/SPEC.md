# SPEC — M3: Frontend Interactive Canvas UI (Next.js + TypeScript)

- **Owner:** Member 4 + AI
- **Exclusive Write Scope:** `frontend/`, `specs/m3-frontend-canvas/`
- **Dependencies:** `specs/00-shared-contracts.md` (**v2.1** — REST API + Typed SSE Contract).
- **Master Plan & Extensibility:** [specs/01-execution-plan-and-extensibility.md](../01-execution-plan-and-extensibility.md)

> **Trọng tâm v2.1 & Quyền Mở rộng Hiệu suất:**
> - **6 Màn hình Luồng chính (`RightFeatureDock`):** (1) Tổng quan & Lịch chủ động (DB cục bộ + đồng bộ Google Calendar), (2) Lịch & Kế hoạch từng môn, (3) Workspace Học tập + Pop-up Quiz 4 câu, (4) Set Đề Thi AI + **Auto Exam Journal**, (5) Database & Bản đồ Tri thức (Folder batch upload partial reject + Graph/Exam DNA), (6) Hồ sơ, Context chung (không dùng style tags) & **Nhật ký Học tập Tự động**.
> - **Tạm ẩn 2 tính năng P2 ngoài lề** khỏi Dock chính (Tab Active Recall/Badges & Tab QnA độc lập).
> - **Mở rộng hiệu suất:** M3 Agent được tự do tối ưu state caching, optimistic UI, biểu đồ tiến độ Exam Journal, trải nghiệm kéo-thả/sửa sự kiện lịch và giảm bundle size cho Cloudflare Pages.

---

## 1. Mục tiêu Module
Xây dựng giao diện học tập hiện đại, trực quan, tốc độ cao trên **Next.js (App Router, TypeScript strict, Tailwind CSS)** — nơi mọi module (`docs`, `graphView`, `Chat + Action-on-Canvas`, `mock/flashcard`, `Socratic Snap`, `Calendar`, `config`) kết nối liền mạch trên một không gian làm việc thống nhất.

## 2. Yêu cầu Giao diện & Kỹ thuật Chi tiết

### 2.1. Kiến trúc Personal Second Brain OS & Thiết kế Thị giác
- **Thẩm mỹ Frosted Dark Glassmorphism (lấy cảm hứng Vinora OS):** Nền tối trầm sâu có ánh sáng ambient xanh rêu/vàng champagne (`backdrop-blur-xl`, kính mờ viền mảnh `border-white/10`), **tuyệt đối không hiển thị badge kỹ thuật/dev** (`MOCK`, `pgvector`, `M1/M2`, `$0.42`) ra giao diện người dùng cuối.
- **Personal Dashboard trung tâm (Trang chủ mặc định):** Quản lý tổng thể toàn bộ hành trình học tập xuyên suốt các môn với các Bento Widgets trọng tâm:
  - **Lịch học & Mốc kỳ thi (`CalendarTimelineWidget`):** Hiển thị trực quan ngày thi & phiên học làm cơ sở cho mọi kế hoạch hiện tại.
  - **Kế hoạch Đề xuất (`StudyPlansWidget`):** Danh sách lộ trình ưu tiên là cổng truy cập trực tiếp vào `graphView`, `Flashcards`, `Mock Exam`.
  - **Chuỗi học (Streak), Pomodoro Timer & Độ sẵn sàng (`FocusStreakPomodoroWidget`):** Đồng hồ Pomodoro 25p/5p hoạt động thật, ma trận chấm Streak 28 ngày và đồng hồ bán nguyệt Readiness.
  - **Chương trình Học kỳ:** Tiến độ thành thạo từng môn dẫn thẳng vào Bản đồ Tri thức.
- **Thanh tính năng nổi bên phải (`RightFeatureDock`):** Pill kính mờ gọn gàng sát mép phải có tooltip chuyển nhanh giữa các không gian chức năng.
- **Trợ lý AI thu gọn góc dưới bên phải (`AgentChatPanel`):** Mặc định thu gọn thành **hình tròn nổi (Floating Orb)** ở góc dưới phải; chỉ bung thành drawer kính mờ khi người dùng bấm vào hoặc khi widget kích hoạt đề xuất AI.

### 2.2. Module Upload Học liệu & Exam DNA Dashboard
- Khu vực kéo-thả upload 3 nhóm: `Slides`, `Curriculum (Đề cương)`, `Exam (Đề thi cũ)`.
- Hiển thị tiến trình **State Machine** (`UPLOADED → PARSING → EMBEDDING → GRAPH → READY`) theo từng file, có nút **Thử lại** khi `FAILED` và badge `"Đã khử trùng lặp (SHA-256)"` nếu file trùng.
- Bảng **Exam DNA Analyzer:** Biểu đồ cột tỷ trọng ra thi theo chương + danh sách chủ đề 🔥 Trọng tâm thi (nhấn vào là nhảy tới đúng node trên `graphView`).
- Thanh **Hybrid Search (`search`):** Tìm kiếm nhanh trong tài liệu, hiển thị snippet + `[File, Trang X]`.

### 2.3. Interactive `graphView` + Mastery Heatmap
- Dùng **React Flow (`@xyflow/react`)** + auto-layout (`dagre` / `elkjs`) hiển thị `concept_nodes` & `concept_edges` (mũi tên có nhãn `PREREQUISITE` / `PART_OF` / `RELATED`).
- **Mastery Heatmap:** Tô viền/nền từng node theo màu: 🔴 Hổng (`< 50%`), 🟡 Đang ôn (`50–79%`), 🟢 Vững (`>= 80%`) + icon 🔥 nếu `is_exam_hotspot=true`.
- **Hiệu ứng Action-on-Canvas:** Khi nhận `ui_action: HIGHLIGHT_GRAPH_NODES` từ Chat SSE, tự động `fitView` zoom mượt vào cụm node đó kèm hiệu ứng pulse nổi bật.
- **Node Detail Drawer:** Click vào 1 node mở ngăn kéo xem tóm tắt, trích dẫn slide, nút *"Tạo Flashcard cho chủ đề này"*, *"Hỏi AI về chủ đề này"* và *"Kiểm tra kiến thức nền bị hổng"*.

### 2.4. Chat Panel + Dual-Channel Typed SSE + Self-Healing Mermaid
- Client SSE parser đọc `POST /api/v1/courses/{id}/chat/stream` và **validate mọi event bằng Zod** (`frontend/src/lib/sse-schema.ts` khớp 100% `specs/00-shared-contracts.md`).
- Hiển thị **Agent Tool Activity Pills** gọn gàng (VD: `✓ Đã tra cứu Slide 12-15`, `✓ Đã đánh dấu 2 node trên Graph`).
- **HITL Confirmation Cards:** Khi nhận `PROPOSE_SCHEDULE` hoặc `PROPOSE_FLASHCARDS`, hiển thị thẻ xem trước trực quan với 2 nút **"Xác nhận lưu"** (`POST /proposals/{id}/confirm`) / **"Bỏ qua"** (disable nút ngay khi đang gửi để chống double-click).
- **Self-Healing Mermaid Component (`MermaidBlock.tsx`):**
  1. Gọi `await mermaid.parse(code)` trước khi render SVG.
  2. Nếu lỗi, tự gọi `POST /api/v1/mermaid/repair` **tối đa 1 lần**.
  3. Nếu vẫn lỗi, render **Fallback Structured Card** (tuyệt đối không để lỗi đỏ của Mermaid hiện ra UI).

### 2.5. Đăng ký Ban đầu, Lịch Chủ động, Exam Journal Tự động & Hồ sơ Không Tag (v2.1)
- **Đăng ký Ban đầu (`AuthLandingView.tsx`):** Form đăng ký tạo tài khoản + ngữ cảnh chung (`major`, `academicYear`, `targetGpa`, `backgroundSummary`) — tự động tạo mục nhật ký khởi đầu (không bắt người dùng viết nhật ký tay).
- **Lịch Chủ động (`SecondBrainDashboard.tsx`):** Tạo/Sửa/Xóa sự kiện trực tiếp trên DB cục bộ độc lập + nút đồng bộ tùy chọn Google Calendar.
- **Exam Studio & Auto Exam Journal (`ExamStudioView.tsx`):** Pop-up thông tin đề trước khi thi, Sticky Question Navigator bên phải khi làm bài, và **tự động ghi nhận kết quả/lỗi sai/mức tăng điểm (`scoreDelta`) vào Exam Journal** ngay khi nộp bài.
- **Hồ sơ & Nhật ký Tự động (`ProfileConfigView.tsx`):** Loại bỏ style tags cứng; hiển thị Context chung + dòng thời gian **Nhật ký Học tập Tự động** (Onboarding, Workspace, Plans, Exam Studio).
- *(P2 Deferred — không ưu tiên đầu tư thêm trong đợt lõi)*: Socratic Snap / QnA độc lập & FSRS Flashcards / Huy hiệu.

## 3. Tiêu chí Nghiệm thu (Acceptance Criteria)
- [ ] `npm run typecheck` (TypeScript strict) và `npm run build` pass 0 lỗi.
- [ ] Unit test cho Zod SSE parser, Self-Healing Mermaid fallback và Client image resizer pass 100%.
- [ ] Giao diện chạy mượt toàn bộ luồng End-to-End trên `http://localhost:3000` (cả ở chế độ Mock lẫn nối thật Backend FastAPI `http://localhost:8000`).
- [ ] Không có lỗi console unhandled rejection hay crash UI khi Backend trả `429`/`503`/`BUDGET_EXCEEDED`.
