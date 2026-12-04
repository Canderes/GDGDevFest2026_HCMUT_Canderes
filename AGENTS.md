---
description: Master governance, 4-person role hierarchy, module boundaries, SOTA rules, and PR review protocol for GDGDevFest2026_HCMUT_Canderes.
---

# AGENTS.md — Hệ thống Điều phối AI Engineering (Team 4 Người)

Tài liệu này là **luật gốc (Single Source of Truth)** cho toàn bộ 4 thành viên và các AI Agent đi kèm trong dự án **Hệ thống Cá nhân hóa Học tập cho Sinh viên Việt Nam** (GDG DevFest 2026 HCMUT — Team Canderes).

Mọi AI Agent làm việc trong repository này **BẮT BUỘC** đọc file này, đọc [SPECS.md](./SPECS.md) và các file luật trong `.agents/rules/` trước khi thiết kế hoặc viết code.

---

## 1. Bối cảnh & Ràng buộc Bất biến (Hard Constraints)

1. **100% Google AI Models:** Mọi tính năng AI tích hợp trong sản phẩm **CHỈ** được sử dụng mô hình của Google (`gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gemini-embedding-001` / `text-embedding-005`, `imagen-3.0/4.0` fast) qua Unified SDK (`google-genai` trên Backend Python). Tuyệt đối không dùng OpenAI, Anthropic, Groq, Cohere hoặc model ngoài hệ Google.
2. **Ngân sách \$5 USD Google Cloud Credits:**
   - Hệ thống chạy **Localhost** qua `docker-compose.yml` (**PostgreSQL 16 + `pgvector`** cục bộ, không dùng dịch vụ Cloud tính phí theo giờ như Vertex Vector Search, Cloud SQL hay GPU Endpoint).
   - Mọi lời gọi AI bắt buộc đi qua `backend/core/vertex_gateway.py` (tích hợp Fallback Chain, Circuit Breaker, FinOps Token Ledger).
   - Unit/Integration test mặc định chạy với `MOCK_AI=true` (**\$0 token**).
3. **Phạm vi đã chốt:** 6 Module cốt lõi + 5 Tính năng đột phá (*Graph Mastery Heatmap*, *Exam DNA Analyzer*, *Socratic Snap & Verify*, *Agent Action-on-Canvas*, *Dynamic Visual Explainer*). **KHÔNG** triển khai luồng Speech/Audio Real-time (Live API).
4. **Trọng tâm chấm giải của BTC:** Ý tưởng giáo dục sắc bén, thuật toán SOTA rõ ràng (Contextual Hybrid RRF, GraphRAG-Lite, FSRS-6, Mastery Backtracking, Bounded ReAct, Generate–Verify–Guide) và độ ổn định kỹ thuật cao khi chạy demo trên `localhost`.

---

## 2. Phân cấp Vai trò & Bản đồ Sở hữu Module (Role Hierarchy)

Mỗi thành viên + AI của họ làm việc độc lập trên **một ranh giới module cố định** để loại bỏ xung đột (merge conflict) và đảm bảo tính trừu tượng (abstraction) qua các Contract chung.

| Vai trò | Thành viên + AI | Phạm vi sở hữu ghi file (Exclusive Write Scope) | Nhánh Git | Trách nhiệm chính |
| :--- | :--- | :--- | :--- | :--- |
| **M0 — Coordinator & Core Infra (Lead)** | **Lead (Bạn) + Coordinator AI** | `AGENTS.md`, `GEMINI.md`, `SPECS.md`, `CHECKPOINTS.md`, `.agents/`, `.github/`, `docker-compose.yml`, `specs/00-shared-contracts.md`, `specs/m0-core-infra/`, `backend/core/`, `backend/db/` | `feat/m0-*`, `chore/core-*` | Kiến trúc tổng thể, DB Migrations (`pgvector`), `VertexGateway` (Fallback + \$5 Guard), Shared Contracts, điều phối liên module, **Review & Merge mọi PR vào `main`** |
| **M1 — Knowledge, RAG & GraphRAG** | **Member 2 + AI** | `backend/modules/knowledge/`, `backend/tests/knowledge/`, `specs/m1-knowledge-rag/` | `feat/m1-*` | Upload `slides`/`curr`/`exam` (Local/GCS Storage Adapter), SHA-256 Deduplication, Async Ingestion Pipeline, Contextual Chunking, Embeddings (768d), **Hybrid Search RRF (`pgvector` + FTS `unaccent`)**, **Knowledge Graph Extraction (`concept_nodes`/`edges`)**, **Exam DNA Analyzer** |
| **M2 — Agents, Socratic & Learning Engine** | **Member 3 + AI** | `backend/modules/agents/`, `backend/modules/learning/`, `backend/tests/agents/`, `backend/tests/learning/`, `specs/m2-agents-learning/` | `feat/m2-*` | **Bounded ReAct Agent (`MAX_STEPS=4`)** + **Dual-Channel Typed SSE**, Tool Registry (`Action-on-Canvas` + HITL Proposals), **Socratic Snap & Verify** (Multimodal + `code_execution`), **Mock/Flashcard Generator (`response_schema`)**, **FSRS-6**, **Mastery Heatmap EMA & Prerequisite Backtracking**, **Calendar & Priority Planner**, **Mermaid Explainer** |
| **M3 — Frontend Interactive Canvas** | **Member 4 + AI** | `frontend/`, `specs/m3-frontend-canvas/` | `feat/m3-*` | **Next.js (TypeScript) App**: Workspace Upload, **Interactive `graphView` + Mastery Heatmap**, **Chat + Typed SSE Action-on-Canvas** (Zod validator, HITL Confirm Cards, **Self-Healing Mermaid**), **Mock Exam & FSRS Flashcard UI**, **Socratic Snap & 3-tier Hint Reveal**, **Major/Profile Config & Calendar UI** |

### Luật ranh giới (Strict Isolation Law)
- **KHÔNG** chỉnh sửa file ngoài `Exclusive Write Scope` của module mình.
- Khi M1/M2/M3 cần thay đổi DB schema, API endpoint hoặc SSE event trong `specs/00-shared-contracts.md`: **KHÔNG tự sửa trực tiếp** — phải mở Issue/PR đề xuất hoặc ghi vào mục `Contract Change Requests` trong `HANDOFF.md` để **M0 (Coordinator)** phê duyệt và cập nhật đồng bộ cho cả 4 thành viên.
- M2 gọi M1 **CHỈ** thông qua interface công khai `KnowledgeService` (không query trực tiếp bảng nội bộ hoặc gọi hàm private của M1).
- M3 gọi Backend **CHỈ** theo OpenAPI + Typed SSE contract đã chốt (tự phát triển song song bằng Mock API / `MOCK_AI=true`).

---

## 3. Quy trình Làm việc Bắt buộc 5 Bước (Mandatory 5-Phase Workflow)

Mỗi task / tính năng trong bất kỳ module nào (M0–M3) đều phải đi qua đủ 5 bước trước khi tạo Pull Request vào `main`:

```mermaid
flowchart LR
    S1["1. Read Context\nSPECS + Module SPEC\n+ HANDOFF + CHECKPOINTS"] --> S2["2. Design Report\nThiết kế chi tiết & xác nhận\nkhớp 00-shared-contracts"]
    S2 --> S3["3. Implement\nCode đúng phạm vi module\ntuân thủ .agents/rules/*"]
    S3 --> S4["4. Verify & Test\nChạy Unit/Contract Tests\n(MOCK_AI=true) + Lint"]
    S4 --> S5["5. Handoff & PR\nCập nhật HANDOFF & CHECKPOINTS\n→ Tạo PR cho M0 Review"]
```

1. **Bước 1 — Nạp Ngữ cảnh:** Đọc `SPECS.md` → `specs/00-shared-contracts.md` → `specs/m<X>-*/SPEC.md` → `specs/m<X>-*/HANDOFF.md` → `specs/m<X>-*/CHECKPOINTS.md`.
2. **Bước 2 — Thiết kế trước khi Code (Skill: `module-design-and-plan`):** Viết rõ bản thiết kế ngắn gọn (file sẽ tạo/sửa, input/output, edge cases, cách test) và đối chiếu contract trước khi sửa code.
3. **Bước 3 — Triển khai cô lập:** Viết code sạch, có type annotations đầy đủ (Python type hints + Pydantic v2 / TypeScript strict + Zod), tuân thủ toàn bộ `.agents/rules/*.md`.
4. **Bước 4 — Kiểm thử & Xác minh (Skill: `contract-and-integration-check`):** Chạy bộ test tự động (`pytest` / `vitest` / typecheck / lint / kiểm tra không vi phạm Google AI-only & module boundary). **Không có bằng chứng test chạy pass → Không mở PR.**
5. **Bước 5 — Bàn giao & Mở PR (Skill: `pr-handoff-and-checkpoint`):** Cập nhật `HANDOFF.md` (việc đã xong, việc tồn đọng, hướng dẫn chạy tiếp cho phiên sau) và `CHECKPOINTS.md` (trạng thái + notes về lỗi gặp phải & cách xử lý), sau đó mở PR theo `.github/pull_request_template.md`.

---

## 4. Quyền hạn & Giao thức Điều phối của M0 (Coordinator Gatekeeper)

- **Nhánh `main` được bảo vệ tuyệt đối:** Không ai (kể cả AI) được push trực tiếp lên `main` (trừ commit khởi tạo repo ban đầu).
- **Mọi PR vào `main` đều qua M0 (Bạn + Coordinator AI) review** bằng skill `coordinator-pr-review`:
  1. Kiểm tra diff chỉ nằm trong phạm vi module được gán.
  2. Kiểm tra 100% tuân thủ `specs/00-shared-contracts.md` và không làm gãy module khác.
  3. Kiểm tra không rò rỉ secret/key, không vi phạm Google AI-only, không tạo chi phí cố định GCP, có xử lý lỗi/fallback.
  4. Kiểm tra đã chạy test pass + cập nhật đầy đủ `HANDOFF.md` và `CHECKPOINTS.md`.
- Chỉ khi tất cả tiêu chí đạt **PASS**, M0 mới approve và **Squash & Merge** vào `main`, đồng thời cập nhật bảng trạng thái tổng tại [CHECKPOINTS.md](./CHECKPOINTS.md).

---

## 5. Skills, Rules & MCP của Workspace

| Loại | Đường dẫn | Mục đích |
| :--- | :--- | :--- |
| **Rules (Luôn áp dụng)** | `.agents/rules/01-google-ai-and-budget-5usd.md` | Luật 100% Google AI Models & kiểm soát ngân sách \$5 |
| **Rules (Luôn áp dụng)** | `.agents/rules/02-module-boundaries-and-contracts.md` | Ranh giới module, abstraction & quy trình đổi contract |
| **Rules (Luôn áp dụng)** | `.agents/rules/03-git-github-pr-protocol.md` | Quy chuẩn GitHub branch, commit, PR & Handoff |
| **Rules (Luôn áp dụng)** | `.agents/rules/04-sota-quality-and-security.md` | Chuẩn kỹ thuật SOTA (RRF, FSRS-6, SSE, HITL, Mermaid, Security) |
| **Skill (Mọi Dev)** | `.agents/skills/module-design-and-plan/SKILL.md` | Lập Design Report & kiểm tra Contract trước khi code |
| **Skill (Mọi Dev)** | `.agents/skills/contract-and-integration-check/SKILL.md` | Kiểm tra tương thích Contract, Boundary & Test trước khi PR |
| **Skill (Mọi Dev)** | `.agents/skills/pr-handoff-and-checkpoint/SKILL.md` | Cập nhật HANDOFF/CHECKPOINTS & tạo PR chuẩn GitHub |
| **Skill (M0 Lead)** | `.agents/skills/coordinator-pr-review/SKILL.md` | Quy trình thẩm định PR toàn diện trước khi merge vào `main` |
| **Skill (QA / Demo)** | `.agents/skills/sota-eval-and-smoke-test/SKILL.md` | Chạy Smoke Test localhost & Golden Eval Harness |
| **MCP & Plugins** | `.agents/mcp-and-plugins.md` | Hướng dẫn cấu hình GitHub MCP, Postgres MCP, Docs MCP, Playwright |

---

## 6. Điều hướng Nhanh

- Bản đồ đặc tả tổng: [SPECS.md](./SPECS.md)
- Trạng thái & Nhật ký lỗi toàn hệ thống: [CHECKPOINTS.md](./CHECKPOINTS.md)
- Kho tài liệu nghiên cứu Vertex AI & SOTA: [docs/README.md](./docs/README.md)
