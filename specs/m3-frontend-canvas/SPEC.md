# SPEC — M3: Frontend Interactive Canvas UI (Next.js + TypeScript)

- **Owner:** Member 4 + AI
- **Exclusive Write Scope:** `frontend/`, `specs/m3-frontend-canvas/`
- **Dependencies:** `specs/00-shared-contracts.md` (REST API + Typed SSE Contract). Có thể phát triển song song 100% bằng Mock Mode trước khi M1/M2 hoàn thiện.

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

### 2.5. Socratic Snap & Verify, Mock Exam, FSRS Flashcards, Config & Calendar
- **Socratic Snap Modal/Tab:** Upload hoặc paste ảnh chụp vở viết tay (tự nén ảnh client-side <= `1024px` JPEG trước khi gửi) hoặc dán code → hiển thị bước sai đầu tiên + nút mở khóa dần **Gợi ý 1 (Socratic) → Gợi ý 2 (Chi tiết) → Lời giải đầy đủ**.
- **FSRS Flashcard Deck:** Hiệu ứng lật thẻ mượt, 4 nút đánh giá chuẩn FSRS-6 (**Quên / Khó / Tốt / Dễ**) kèm hiển thị ngày ôn tiếp theo.
- **Mock Exam Runner:** Chọn chế độ (*Theo Exam DNA* / *Theo Node đỏ* / *Tổng hợp*), đồng hồ bấm giờ, nộp bài xem điểm + cập nhật ngay màu Heatmap trên `graphView`.
- **Calendar & Study Plan:** Lịch học theo tuần/tháng, thanh tiến độ (`progress`), nút *"Tự động lập lịch ôn thi"* và checkbox đánh dấu hoàn thành từng buổi.
- **Config (`major` & Learning Profile):** Trang cài đặt chuyên ngành, năm học, mục tiêu GPA, phong cách học (`visual_examples` / `formal_theory` / `practice_first`).

## 3. Tiêu chí Nghiệm thu (Acceptance Criteria)
- [ ] `npm run typecheck` (TypeScript strict) và `npm run build` pass 0 lỗi.
- [ ] Unit test cho Zod SSE parser, Self-Healing Mermaid fallback và Client image resizer pass 100%.
- [ ] Giao diện chạy mượt toàn bộ luồng End-to-End trên `http://localhost:3000` (cả ở chế độ Mock lẫn nối thật Backend FastAPI `http://localhost:8000`).
- [ ] Không có lỗi console unhandled rejection hay crash UI khi Backend trả `429`/`503`/`BUDGET_EXCEEDED`.
