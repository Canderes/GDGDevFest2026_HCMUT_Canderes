# Hướng dẫn Ứng dụng MCP Servers & Plugins cho Team 4 Người

Hệ thống chạy trên **Localhost** nhưng sử dụng các **MCP Servers (Model Context Protocol)** và **Workspace Skills** để đồng bộ tự động giữa 4 AI Agent của team, giúp giảm sai lệch contract, tự kiểm tra DB/UI và chuẩn hóa quy trình review PR trên GitHub.

---

## 1. Bộ 4 MCP Server Khuyến nghị cho Team

| MCP Server | Ai nên bật | Transport | Tác dụng thực tế trong dự án |
| :--- | :--- | :--- | :--- |
| **1. GitHub MCP** | Cả 4 người (đặc biệt **M0 Coordinator**) | Stdio (`npx @modelcontextprotocol/server-github`) hoặc Remote Streamable HTTP | Tạo branch/PR chuẩn template, đọc PR diff, comment review trực tiếp, đồng bộ Issue `contract-change` |
| **2. PostgreSQL MCP (Read-Only)** | **M0, M1, M2** | Stdio (`npx @modelcontextprotocol/server-postgres`) | Cho phép AI kiểm tra trực tiếp schema 15 bảng, index `pgvector` HNSW, `content_tsv`, kết quả RRF query trên Docker `localhost:5432` mà không phải copy-paste SQL thủ công |
| **3. Context7 / Library Docs MCP** | Cả 4 người | Stdio (`npx @upstash/context7-mcp`) | Tra cứu tài liệu mới nhất của `google-genai`, FastAPI, SQLAlchemy 2.0, Next.js 15, `@xyflow/react`, `ts-fsrs`, `mermaid` — tránh AI sinh code theo API cũ bị deprecated |
| **4. Playwright / Chrome DevTools MCP** | **M3 (Frontend) & M0 (QA/Demo)** | Stdio (`npx @playwright/mcp`) hoặc Plugin `chrome-devtools-plugin` | Tự động mở `http://localhost:3000`, chụp ảnh màn hình kiểm tra `graphView` Heatmap, kiểm tra không có console error và test luồng HITL SSE end-to-end |

---

## 2. Cách Thiết lập nhanh trên máy từng Thành viên

1. Copy file mẫu [.agents/mcp_config.example.json](./mcp_config.example.json) vào cấu hình MCP cục bộ của IDE/Agent bạn đang dùng (ví dụ `~/.gemini/config/mcp_config.json` cho Antigravity, hoặc `.cursor/mcp.json` / cấu hình tương đương).
2. Điền biến môi trường `GITHUB_PERSONAL_ACCESS_TOKEN` cá nhân (**KHÔNG commit token thật vào Git**).
3. Đảm bảo PostgreSQL MCP trỏ vào `postgresql://canderes:canderes@localhost:5432/canderes_db` với quyền **read-only** để AI không tự ý chạy lệnh `DROP`/`DELETE` ngoài migration.

---

## 3. Plugins hữu ích trên Antigravity Marketplace (Nếu thành viên dùng Antigravity)
- **Chrome DevTools Plugin** (`antigravity-plugins-official/plugin/chrome-devtools-plugin`): Debug DOM, network SSE stream và hiệu năng render của React Flow `graphView` trên `localhost:3000`.
- **Gemini API Plugin** (`antigravity-plugins-official/plugin/gemini-api`): Tài liệu & công cụ hỗ trợ nhanh cho Unified SDK `google-genai` / `@google/genai`.

---

## 4. Tương thích Đa nền tảng AI (Cross-Agent Compatibility)
Vì 4 thành viên trong team có thể dùng các công cụ AI khác nhau (Antigravity, Gemini CLI, Cursor, Claude Code, Codex...), cấu trúc repo đã được thiết kế theo chuẩn mở:
- `AGENTS.md` (chuẩn mở được hầu hết coding agents đọc tự động) + `GEMINI.md`.
- `.agents/rules/*.md` và `.agents/skills/*/SKILL.md` (chuẩn progressive disclosure).
- Mọi quy trình đều chạy được bằng câu lệnh chuẩn (`pytest`, `npm run typecheck`, `git diff`) nên **không bị phụ thuộc khóa cứng vào 1 IDE duy nhất**.
