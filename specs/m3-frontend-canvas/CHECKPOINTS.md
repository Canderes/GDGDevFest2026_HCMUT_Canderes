# CHECKPOINTS — M3: Frontend Interactive Canvas UI

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M3-CP1` | Next.js Scaffold + Zod Contracts + Typed SSE Client + Mock Provider | `DONE_PROTOTYPE` | Prototype | Chạy độc lập bằng Mock Contract (`$0`) |
| `M3-CP2` | Interactive `graphView` (React Flow + Heatmap + Highlight pulse + Drawer) | `DONE_PROTOTYPE` | Prototype | Phản ứng trực tiếp với `HIGHLIGHT_GRAPH_NODES` |
| `M3-CP3` | Chat Panel + Agent Tool Pills + HITL Cards + Self-Healing Mermaid | `DONE_PROTOTYPE` | Prototype | Có 1-shot repair + fallback outline cards |
| `M3-CP4` | Docs Upload (State Machine UI + SHA-256 Dedup) + Hybrid Search + Exam DNA | `DONE_PROTOTYPE` | Prototype | Hỗ trợ tìm kiếm không dấu & nhảy node |
| `M3-CP5` | Socratic Snap (3-tier) + FSRS Flashcards + Mock Exam + Calendar + Config | `DONE_PROTOTYPE` | Prototype | Sẵn sàng nối Backend thật khi `NEXT_PUBLIC_USE_MOCK=false` |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| 2026-12-04 | Workspace đang mở ở thư mục con `docs/` khiến sandbox terminal chưa truy cập được `../frontend` & `npm` | Mở nhầm thư mục con thay vì repo root | Mở lại Antigravity tại `/Users/quytrandinh/code/personal/GDGDevFest2026_HCMUT_Canderes` để chạy `npm install` & `npm run dev` |
