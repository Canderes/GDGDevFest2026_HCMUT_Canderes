# CHECKPOINTS — M3: Frontend Interactive Canvas UI

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M3-CP1` | Next.js Scaffold + Zod Contracts v2 + Typed SSE Client + HTTP/Mock Abstraction + JWT & Error Guard | `IN_REVIEW` | `feat/m3-contract-v2-sync` | 100% `camelCase` Contract v2, `ApiClientError` (`429`/`503`/`BUDGET_EXCEEDED`), 21/21 unit tests pass |
| `M3-CP2` | Interactive `graphView` (React Flow + Heatmap + Highlight pulse + Drawer) | `DONE_PROTOTYPE` | Prototype + `feat/m3-contract-v2-sync` | Phản ứng trực tiếp với `HIGHLIGHT_GRAPH_NODES`, giữ nguyên UI đã chốt |
| `M3-CP3` | Chat Panel + Agent Tool Pills + HITL Cards + Self-Healing Mermaid (1-shot repair + fallback) | `IN_REVIEW` | `feat/m3-contract-v2-sync` | Đã tách `mermaid-helper.ts` + 5 unit tests xác minh tối đa 1 lần gọi repair |
| `M3-CP4` | Docs Upload (State Machine UI + SHA-256 Dedup + Batch `<=10 files`/`<=15MB`) + Hybrid Search + Exam DNA | `IN_REVIEW` | `feat/m3-contract-v2-sync` | Hỗ trợ upload `File` thật & guard `ISS-002` trước khi gửi Backend |
| `M3-CP5` | Socratic Snap (Client Image Resizer `<=1024px` JPEG 80% + 3-tier) + FSRS Flashcards + Exam Studio v2 + Calendar + Config | `IN_REVIEW` | `feat/m3-contract-v2-sync` | Nối sạch qua `studyApi` + 6 unit tests cho Image Resizer; sẵn sàng bật `NEXT_PUBLIC_USE_MOCK=false` |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| 2026-12-04 | Workspace đang mở ở thư mục con `docs/` khiến sandbox terminal chưa truy cập được `../frontend` & `npm` | Mở nhầm thư mục con thay vì repo root | Mở lại Antigravity tại thư mục gốc `GDGDevFest2026_HCMUT_Canderes` để chạy `npm install` & `npm run dev` |
| 2026-12-05 | `winget install OpenJS.NodeJS.LTS` báo `Installation abandoned` trên Windows | Hộp thoại UAC quyền Admin bị hủy/timeout khi chạy silent trong terminal IDE | Cài trực tiếp bản portable chính thức `node-v22.23.5-win-x64.zip` vào `%LOCALAPPDATA%\Programs\nodejs` và thêm vào User `PATH` |
| 2026-12-05 | `npm run lint` dừng hỏi cấu hình tương tác (`How would you like to configure ESLint?`) | `frontend/` chưa có file `.eslintrc.json` | Thêm `frontend/.eslintrc.json` (`{ "extends": "next/core-web-vitals" }`) để lint chạy non-interactive 0 lỗi |
| 2026-12-05 | `api-client.ts` còn sót payload `snake_case` v1 (`top_k`, `active_node_ids`, `broken_code`) và route cũ `/courses/{id}/flashcards/due` | Chưa đồng bộ sau khi M0 khóa `00-shared-contracts.md` v2 | Chuẩn hóa toàn bộ `api-client.ts` sang `camelCase` + route v2 và khóa bằng `api-client.test.ts` |
