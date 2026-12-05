# CHECKPOINTS — M3: Frontend Interactive Canvas UI

## 1. Danh sách Milestone & Trạng thái

| ID | Hạng mục | Trạng thái | Commit / PR | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| `M3-CP1` | Next.js Scaffold + Zod Contracts v2.1 + Typed SSE Client + HTTP/Mock Abstraction + JWT & Partial Batch Reject | `DONE` | `main` | 100% `camelCase` Contract v2.1, `ApiClientError`, **22/22 unit tests pass** |
| `M3-CP2` | Interactive `graphView` (React Flow + Heatmap + Highlight pulse + Drawer) | `DONE` | `main` | Phản ứng trực tiếp với `HIGHLIGHT_GRAPH_NODES` |
| `M3-CP3` | Chat Panel + Agent Tool Pills + HITL Cards + Self-Healing Mermaid (1-shot repair + fallback) | `DONE` | `main` | Đã tách `mermaid-helper.ts` + 5 unit tests |
| `M3-CP4` | Docs Upload (State Machine UI + SHA-256 Dedup + Partial Batch `<=10 files`/`<=15MB`) + Hybrid Search + Exam DNA | `DONE` | `main` | Khớp 100% quyết định PR #2 M1 (`files`, `rejected[{index,filename,code,reason}]`) |
| `M3-CP5` | Core Flow v2.1: Đăng ký/Onboarding + Profile Journal (không tag) + Lịch CRUD/Google Sync + Exam Journal (ẩn 2 tab P2) | `DONE` | `main` | Đã merge nền tảng v2.1 |
| `M3-CP6` | Nhịp 1 Live Integration Polish: Ingestion Polling + `rejected[]` UI + Retry `FAILED` + Calendar Edit (`PATCH`) + Exam Trend SVG Chart | `IN_REVIEW` | `feat/m3-live-integration-polish` | 25/25 Vitest tests PASS, static export build PASS, sẵn sàng nối Live Backend M0+M1+M2 |

## 2. Notes về Lỗi & Bài học Kỹ thuật (Error & Fix Log)

| Ngày | Mã lỗi / Triệu chứng | Nguyên nhân gốc | Cách khắc phục / Phòng ngừa |
| :--- | :--- | :--- | :--- |
| 2026-12-04 | Workspace đang mở ở thư mục con `docs/` khiến sandbox terminal chưa truy cập được `../frontend` & `npm` | Mở nhầm thư mục con thay vì repo root | Mở lại Antigravity tại thư mục gốc `GDGDevFest2026_HCMUT_Canderes` để chạy `npm install` & `npm run dev` |
| 2026-12-05 | `winget install OpenJS.NodeJS.LTS` báo `Installation abandoned` trên Windows | Hộp thoại UAC quyền Admin bị hủy/timeout khi chạy silent trong terminal IDE | Cài trực tiếp bản portable chính thức `node-v22.23.5-win-x64.zip` vào `%LOCALAPPDATA%\Programs\nodejs` và thêm vào User `PATH` |
| 2026-12-05 | `npm run lint` dừng hỏi cấu hình tương tác (`How would you like to configure ESLint?`) | `frontend/` chưa có file `.eslintrc.json` | Thêm `frontend/.eslintrc.json` (`{ "extends": "next/core-web-vitals" }`) để lint chạy non-interactive 0 lỗi |
| 2026-12-05 | `api-client.ts` còn sót payload `snake_case` v1 (`top_k`, `active_node_ids`, `broken_code`) và route cũ `/courses/{id}/flashcards/due` | Chưa đồng bộ sau khi M0 khóa `00-shared-contracts.md` v2 | Chuẩn hóa toàn bộ `api-client.ts` sang `camelCase` + route v2 và khóa bằng `api-client.test.ts` |
