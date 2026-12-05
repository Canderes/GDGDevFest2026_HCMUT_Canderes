---
description: Enforce 100% Google AI Models compliance and strict $5 USD Google Cloud Credit budget protection across all modules.
---

# Rule 01 — 100% Google AI Models & Bảo vệ Ngân sách \$5 USD

## 1. Luật Bắt buộc về Mô hình AI (Competition Rule)
- **CHỈ** sử dụng mô hình AI của Google qua Unified SDK `google-genai`:
  - Text / Multimodal / Agent: `gemini-2.5-flash-lite`, `gemini-2.5-flash` (ưu tiên chính).
  - Embeddings: `gemini-embedding-001` (hoặc `text-embedding-005`) với `output_dimensionality=768`.
  - Hình ảnh minh họa (nếu user chủ động bấm): `imagen-3.0-fast` / `imagen-4.0-fast`.
- **CẤM TUYỆT ĐỐI:** Import hoặc gọi `openai`, `anthropic`, `groq`, `cohere`, `mistralai`, hoặc các gói cũ đã deprecated (`google-generativeai`, `vertexai.generative_models`).
- **KHÔNG** triển khai tính năng Live Speech/Audio streaming (đã loại khỏi phạm vi).

## 2. Luật Bảo vệ Ngân sách \$5 USD / Thành viên (DevFest Credits)
- **Phân bổ Credits:** Mỗi thành viên nhận \$5 USD Google Cloud Credits → khuyến khích dev/test live trên GCP Project cá nhân (mặc định khóa bảo vệ `BUDGET_SOFT_CAP_USD=3.50`, `BUDGET_HARD_CAP_USD=4.50` trên từng project) và giữ nguyên 1 GCP Project Demo chính sạch quỹ cho ngày chấm thi.
- **Zero Direct Client Instantiation:** Không tự khởi tạo `genai.Client()` trong M1, M2 hay M3. Mọi lời gọi AI trong Backend **bắt buộc** đi qua `backend/core/vertex_gateway.py` (của M0). Frontend **tuyệt đối không** gọi trực tiếp Vertex AI.
- **Zero Fixed-Cost Cloud Services (Cả Localhost lẫn Deploy cơ bản):**
  - **CẤM TUYỆT ĐỐI** các dịch vụ tính phí cố định theo giờ: Vertex AI Vector Search, Cloud SQL, GPU Endpoints, Dedicated Load Balancer, Veo video generation.
  - **Dev cục bộ:** Localhost trên PostgreSQL 16 + `pgvector` (`docker-compose.yml`).
  - **Deploy cơ bản (Free-Tier Native):** **Cloudflare Pages** (Frontend tĩnh), **Google Cloud Run** (Backend scale-to-zero deploy từ Google Cloud Shell), **Neon / Supabase Free Tier** (PostgreSQL 16 + `pgvector` + `unaccent`), **Cloudflare R2 / GCS Free** (file upload). Không chạy server/DB lâu dài trong Cloud Shell (tự tắt sau 20 phút idle).
- **Bắt buộc `MOCK_AI=true` trong Unit/Integration Tests:** Không đốt credit thật khi chạy `pytest`, `vitest` hoặc dev UI.
- **Giới hạn Token đầu ra:** Mọi lệnh gọi `generate_text` / `generate_multimodal` đều phải đặt rõ `max_output_tokens` hợp lý (VD: `512–1024` cho chat/repair, `2048` cho quiz/graph).
- **Tôn trọng FinOps Cap:** Khi `VertexGateway` báo `BUDGET_EXCEEDED` (>= `BUDGET_HARD_CAP_USD`) hoặc `DEGRADED_LITE` (>= `BUDGET_SOFT_CAP_USD`), module phải xử lý mượt (trả thông báo thân thiện hoặc dữ liệu DB) — không được crash hay retry vòng lặp.
- **Không lưu cứng Secret:** Không bao giờ commit API key, `.env`, Cloudflare token hay file Service Account JSON vào Git.
