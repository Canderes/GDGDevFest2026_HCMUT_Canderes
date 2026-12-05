# SPECS.md — Bản đồ Đặc tả Toàn hệ thống (Master Linking Map)

> File này **chỉ đóng vai trò bản đồ liên kết trung tâm** tới toàn bộ đặc tả kỹ thuật, hợp đồng dữ liệu (contracts), nhật ký bàn giao (handoff), điểm kiểm soát (checkpoints), luật (rules), kỹ năng (skills) và tài liệu nghiên cứu của dự án. Không viết chi tiết triển khai trực tiếp tại đây.

---

## 1. Điều phối & Quản trị Chung (Governance)

- Luật gốc & Bản đồ phân vai Team 4 người: [AGENTS.md](./AGENTS.md)
- Entry point cho Gemini/Antigravity Agents: [GEMINI.md](./GEMINI.md)
- Bảng Trạng thái & Nhật ký lỗi toàn hệ thống: [CHECKPOINTS.md](./CHECKPOINTS.md)
- Mẫu Pull Request GitHub: [.github/pull_request_template.md](./.github/pull_request_template.md)

---

## 2. Hợp đồng Dùng chung & Kế hoạch Triển khai (Single Source of Truth)

- **DB Schema (`pgvector`), REST API, Typed SSE Events, Internal Service Interfaces & Error Format (v2.1):**
  → [specs/00-shared-contracts.md](./specs/00-shared-contracts.md)
- **Kế hoạch Triển khai Song song, Auto-Journal & Quyền Mở rộng Hiệu suất cho 4 Agents:**
  → [specs/01-execution-plan-and-extensibility.md](./specs/01-execution-plan-and-extensibility.md)

---

## 3. Đặc tả, Bàn giao & Checkpoints theo Từng Module

| Module | Vai trò | Đặc tả (`SPEC.md`) | Bàn giao (`HANDOFF.md`) | Trạng thái & Lỗi (`CHECKPOINTS.md`) |
| :--- | :--- | :--- | :--- | :--- |
| **M0 — Core Infra & Coordinator** | Lead + Coordinator AI | [specs/m0-core-infra/SPEC.md](./specs/m0-core-infra/SPEC.md) | [specs/m0-core-infra/HANDOFF.md](./specs/m0-core-infra/HANDOFF.md) | [specs/m0-core-infra/CHECKPOINTS.md](./specs/m0-core-infra/CHECKPOINTS.md) |
| **M1 — Knowledge, RAG & GraphRAG** | Member 2 + AI | [specs/m1-knowledge-rag/SPEC.md](./specs/m1-knowledge-rag/SPEC.md) | [specs/m1-knowledge-rag/HANDOFF.md](./specs/m1-knowledge-rag/HANDOFF.md) | [specs/m1-knowledge-rag/CHECKPOINTS.md](./specs/m1-knowledge-rag/CHECKPOINTS.md) |
| **M2 — Agents, Socratic & Learning** | Member 3 + AI | [specs/m2-agents-learning/SPEC.md](./specs/m2-agents-learning/SPEC.md) | [specs/m2-agents-learning/HANDOFF.md](./specs/m2-agents-learning/HANDOFF.md) | [specs/m2-agents-learning/CHECKPOINTS.md](./specs/m2-agents-learning/CHECKPOINTS.md) |
| **M3 — Frontend Canvas UI** | Member 4 + AI | [specs/m3-frontend-canvas/SPEC.md](./specs/m3-frontend-canvas/SPEC.md) | [specs/m3-frontend-canvas/HANDOFF.md](./specs/m3-frontend-canvas/HANDOFF.md) | [specs/m3-frontend-canvas/CHECKPOINTS.md](./specs/m3-frontend-canvas/CHECKPOINTS.md) |

---

## 4. Workspace Rules (`.agents/rules/`)

- Luật 01 — 100% Google AI Models & Bảo vệ Ngân sách \$5: [.agents/rules/01-google-ai-and-budget-5usd.md](./.agents/rules/01-google-ai-and-budget-5usd.md)
- Luật 02 — Ranh giới Module & Hợp đồng Contract-First: [.agents/rules/02-module-boundaries-and-contracts.md](./.agents/rules/02-module-boundaries-and-contracts.md)
- Luật 03 — Quy chuẩn Git, GitHub Branch, PR & Handoff: [.agents/rules/03-git-github-pr-protocol.md](./.agents/rules/03-git-github-pr-protocol.md)
- Luật 04 — Chất lượng SOTA, Độ ổn định & Bảo mật: [.agents/rules/04-sota-quality-and-security.md](./.agents/rules/04-sota-quality-and-security.md)

---

## 5. Workspace Skills & MCP (`.agents/`)

- Skill — Thiết kế & Lập kế hoạch Module trước khi code: [.agents/skills/module-design-and-plan/SKILL.md](./.agents/skills/module-design-and-plan/SKILL.md)
- Skill — Kiểm tra Contract, Boundary & Test trước khi PR: [.agents/skills/contract-and-integration-check/SKILL.md](./.agents/skills/contract-and-integration-check/SKILL.md)
- Skill — Cập nhật Handoff, Checkpoints & Mở PR chuẩn: [.agents/skills/pr-handoff-and-checkpoint/SKILL.md](./.agents/skills/pr-handoff-and-checkpoint/SKILL.md)
- Skill — Thẩm định & Review PR của Coordinator (M0): [.agents/skills/coordinator-pr-review/SKILL.md](./.agents/skills/coordinator-pr-review/SKILL.md)
- Skill — Chạy Localhost Smoke Test & Golden Eval Harness: [.agents/skills/sota-eval-and-smoke-test/SKILL.md](./.agents/skills/sota-eval-and-smoke-test/SKILL.md)
- Hướng dẫn Cấu hình MCP Servers & Plugins cho Team: [.agents/mcp-and-plugins.md](./.agents/mcp-and-plugins.md)
- File mẫu cấu hình MCP: [.agents/mcp_config.example.json](./.agents/mcp_config.example.json)

---

## 6. Tài liệu Nghiên cứu Nền tảng (`docs/`)

- Mục lục nghiên cứu Vertex AI API & SOTA: [docs/README.md](./docs/README.md)
- Phạm vi sản phẩm đã chốt (6 Core + 5 Breakthrough): [docs/10-product-brainstorm-and-feature-spec.md](./docs/10-product-brainstorm-and-feature-spec.md)
- Bản thiết kế Kỹ thuật SOTA Tối ưu & Độ ổn định: [docs/11-sota-optimization-and-reliability.md](./docs/11-sota-optimization-and-reliability.md)
