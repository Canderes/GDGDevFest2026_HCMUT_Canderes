# Tài liệu Kỹ thuật: Nghiên cứu Hệ sinh thái Vertex AI API

Tài liệu này phân tích toàn diện những gì có thể xây dựng bằng **Google Cloud Vertex AI API** ở góc độ kỹ thuật phần mềm (Backend, Full-stack, AI Engineering), kèm theo ví dụ code thực tế bằng **Python (`google-genai`)** và **TypeScript/Node.js (`@google/genai`)**.

---

## 1. Vertex AI là gì ở góc độ kiến trúc hệ thống?

**Vertex AI** là nền tảng AI hợp nhất của Google Cloud, chia làm hai mảng chính nhưng dùng chung hạ tầng IAM, VPC, Billing và Cloud Storage:

1. **Generative AI trên Vertex AI (Trọng tâm tài liệu này):** Truy cập các mô hình nền tảng (Gemini, Imagen, Veo, Lyria, Embeddings, Partner & Open Models trên Model Garden) cùng các dịch vụ xoay quanh như Grounding, RAG Engine, Agent Engine, Context Caching, Batch API, Evaluation và Model Armor.
2. **Classic ML & MLOps (Bổ trợ):** Huấn luyện mô hình tùy biến (Custom Training), AutoML, Feature Store, Vertex AI Pipelines (Kubeflow), Model Registry và Endpoint Serving (GPU/TPU).

```mermaid
flowchart TB
    App["Ứng dụng Backend / AI Service\n(Python google-genai | TS @google/genai | REST)"]
    Auth["Lớp Xác thực\n(GCP IAM / ADC hoặc Express Mode API Key)"]
    Armor["Model Armor (Tùy chọn)\nPrompt Injection / PII / URL Guardrails"]

    subgraph Vertex["Google Cloud Vertex AI Platform"]
        direction TB
        Gen["Core Generative API\nGemini (Text, Vision, Audio, Video, Thinking, Live)"]
        Media["Generative Media\nImagen (Ảnh) | Veo (Video) | Lyria (Nhạc)"]
        Knowledge["Knowledge & Grounding\nGoogle Search | Maps | RAG Engine | Vector Search | Embeddings"]
        Agent["Agent Platform\nADK | Agent Engine (Sessions, Memory Bank, Sandbox)"]
        Scale["Scale & Multi-Model\nContext Caching | Batch API | Model Garden (Claude, Llama, OpenAI-compat)"]
        Ops["Lifecycle & Governance\nSupervised Fine-Tuning | Gen AI Evaluation | VPC-SC / Data Residency"]
    end

    Storage["Dữ liệu GCP\nCloud Storage (gs://) | BigQuery | Discovery Engine"]

    App --> Auth --> Armor --> Vertex
    Vertex <--> Storage
```

---

## 2. Vertex AI API vs. Gemini Developer API (AI Studio)

Cả hai đều sử dụng chung bộ **Unified Google Gen AI SDK (`google-genai` / `@google/genai`)**, cho phép chuyển đổi gần như không cần sửa logic gọi model, nhưng khác biệt rõ về kiến trúc vận hành:

| Tiêu chí kỹ thuật | Gemini Developer API (AI Studio) | Vertex AI API (Google Cloud) |
| :--- | :--- | :--- |
| **Xác thực** | API Key (`GEMINI_API_KEY`) | Google Cloud IAM / OAuth2 / ADC (hoặc API Key trong Express Mode) |
| **Truyền file dung lượng lớn** | Bắt buộc upload qua Files API (lưu tạm) | Truyền trực tiếp URI **Google Cloud Storage (`gs://...`)** — không tốn bước upload trung gian |
| **Hệ sinh thái mở rộng** | Tập trung vào Gemini + Media cơ bản | Đầy đủ: RAG Engine, Vertex AI Search, Vector Search, Agent Engine, Model Garden (Claude, Llama...), Model Armor, BigQuery Batch |
| **Quyền riêng tư & Compliance** | Phụ thuộc gói Free/Paid | Cam kết không dùng dữ liệu khách hàng để train model; hỗ trợ HIPAA, SOC 2, ISO, VPC-SC, CMEK |
| **Data Residency** | Toàn cầu (không cố định vùng) | Khóa vùng dữ liệu theo region (`us-central1`, `asia-southeast1`, `europe-west1`...) hoặc dùng `global` |
| **Hạn mức & SLA** | Rate limit cố định theo tier | Quota cao, hỗ trợ **Provisioned Throughput** (mua băng thông riêng), SLA doanh nghiệp |

---

## 3. Bản đồ Tính năng & Mục lục Tài liệu (Feature Map)

Mỗi tài liệu trong thư mục này tập trung sâu vào một nhóm tính năng kỹ thuật có thể áp dụng trực tiếp vào code:

| Tài liệu | Nhóm tính năng chính | Thành phần API / SDK cốt lõi | Ứng dụng thực tế trong code |
| :--- | :--- | :--- | :--- |
| [01-authentication-and-sdk-setup.md](./01-authentication-and-sdk-setup.md) | **Xác thực, Express Mode & SDK Setup** | `google-genai`, `@google/genai`, ADC, IAM, Express Mode API Key, `count_tokens` | Khởi tạo client chuẩn production, quản lý credential, ước lượng token & retry |
| [02-text-multimodal-and-reasoning.md](./02-text-multimodal-and-reasoning.md) | **Multimodal, Streaming & Thinking** | `generate_content`, `generate_content_stream`, `Part.from_uri("gs://...")`, `ThinkingConfig` | Phân tích PDF/ảnh/video dài, chat streaming SSE, bật suy luận sâu cho logic phức tạp |
| [03-structured-outputs-tools-and-code-execution.md](./03-structured-outputs-tools-and-code-execution.md) | **Structured Outputs, Function Calling & Code Execution** | `response_schema` (Pydantic/Zod), `FunctionDeclaration`, `code_execution` | Ép JSON chuẩn kiểu dữ liệu, tích hợp DB/REST API nội bộ, tự chạy code Python tính toán |
| [04-realtime-multimodal-live-api.md](./04-realtime-multimodal-live-api.md) | **Live API (Audio/Video thời gian thực)** | `client.aio.live.connect`, `ai.live.connect`, WebSocket PCM 16kHz/24kHz | Trợ lý giọng nói độ trễ thấp, ngắt lời tự nhiên (barge-in), chia sẻ màn hình/camera live |
| [05-media-generation-imagen-veo-lyria.md](./05-media-generation-imagen-veo-lyria.md) | **Sinh Media: Imagen, Veo & Lyria** | `generate_images`, `generate_videos` (LRO), Lyria REST/SDK, Gemini Native Image | Tạo & chỉnh sửa ảnh sản phẩm, dựng video có âm thanh, sinh nhạc nền tự động |
| [06-grounding-embeddings-rag-and-vector-search.md](./06-grounding-embeddings-rag-and-vector-search.md) | **Grounding, Embeddings, RAG & Vector Search** | `google_search`, `google_maps`, `url_context`, `embed_content`, RAG Engine, Vector Search | Chống bịa đặt (hallucination), tìm kiếm ngữ nghĩa đa phương thức, hỏi đáp tài liệu nội bộ |
| [07-agents-adk-and-agent-engine.md](./07-agents-adk-and-agent-engine.md) | **AI Agents với ADK & Agent Engine** | `google-adk`, Vertex Sessions, Memory Bank, Agent Engine Sandbox | Xây hệ thống Multi-Agent có bộ nhớ dài hạn và môi trường chạy code cô lập |
| [08-performance-cost-and-model-garden.md](./08-performance-cost-and-model-garden.md) | **Caching, Batch API & Model Garden** | `caches.create`, `batches.create`, OpenAI-compatible endpoint, Claude/Llama MaaS | Giảm 50–90% chi phí token, chạy pipeline dữ liệu lớn, gọi đa model không khóa nền tảng |
| [09-tuning-evaluation-security-and-mlops.md](./09-tuning-evaluation-security-and-mlops.md) | **Fine-Tuning, Evaluation, Bảo mật & Giới hạn** | Supervised Fine-Tuning (SFT), Gen AI Eval Service, Model Armor, Safety Settings | Tối ưu chất lượng theo miền dữ liệu, đánh giá tự động CI/CD, chống prompt injection & rò rỉ PII |
| [10-product-brainstorm-and-feature-spec.md](./10-product-brainstorm-and-feature-spec.md) | **Đặc tả Brainstorming Sản phẩm & Phạm vi đã chốt** | 5 trụ cột đề bài, 100% Google AI Models, Ngân sách \$5 Credits | 6 module cốt lõi + 5 tính năng đột phá đã chốt (bỏ Live Speech) |
| [11-sota-optimization-and-reliability.md](./11-sota-optimization-and-reliability.md) | **Kỹ thuật SOTA Tối ưu & Độ ổn định Toàn hệ thống** | Contextual Hybrid RRF, GraphRAG-Lite, FSRS-6, Typed SSE, Circuit Breaker | Thiết kế độ chịu lỗi, chống ảo giác, tối ưu hiệu năng và bảo vệ ngân sách \$5 |

---

## 4. Danh mục Model tiêu biểu trên Vertex AI

> **Lưu ý về Model ID & Region:** Tên model và phiên bản ổn định (GA vs Preview) có thể khác nhau theo từng region (`global` thường cập nhật model mới sớm nhất, trong khi `us-central1` hỗ trợ đầy đủ nhất các dịch vụ như RAG Engine / Tuning / Veo). Luôn cấu hình `MODEL_ID` qua biến môi trường để dễ nâng cấp không cần sửa code.

| Nhóm Model | Model ID tham khảo | Điểm mạnh kỹ thuật | Tác vụ phù hợp |
| :--- | :--- | :--- | :--- |
| **Gemini 4 Series** (Frontier) | `gemini-4-argon`, `gemini-4-carbon`, `gemini-4-neon`, `gemini-4-hydrogen` | Suy luận sâu nhất (`thinking_level`), coding & agentic dài hạn, tốc độ tối ưu theo từng tier | Agent tự chủ, phân tích kiến trúc, lập trình & bài toán đa bước phức tạp |
| **Gemini 3 / 3.x Series** | `gemini-3.8-flash`, `gemini-3.8-live`, `gemini-3.5-flash`, `gemini-3.5-flash-lite` | Cân bằng tối ưu trí thông minh / chi phí / độ trễ, hỗ trợ `thinking_level` và Live API | Backend API lưu lượng cao, voice/video real-time, extraction quy mô lớn |
| **Gemini 2.5 Series** (Ổn định rộng rãi) | `gemini-2.5-pro`, `gemini-2.5-flash`, `gemini-2.5-flash-lite` | Rất ổn định trên hầu hết region, hỗ trợ `thinking_budget`, context window lớn, multimodal mạnh | Ứng dụng production tiêu chuẩn, RAG, structured output, fallback an toàn |
| **Imagen (Tạo/Sửa ảnh)** | `imagen-4.0`, `imagen-3.0-generate-002`, `imagen-3.0-capability` | Render chữ trong ảnh sắc nét, ảnh chân thực, inpainting/outpainting, customization | Thiết kế marketing, tạo asset UI, chỉnh sửa ảnh theo ảnh mẫu |
| **Veo (Tạo Video)** | `veo-3.1-generate-001`, `veo-3.0`, `veo-2.0` | Text-to-Video, Image-to-Video, sinh âm thanh & lời thoại đồng bộ (Veo 3+) | Video quảng cáo ngắn, storyboard động, demo sản phẩm |
| **Lyria (Tạo Nhạc)** | `lyria-2`, `lyria-3-pro` | Tạo nhạc nền theo prompt, kiểm soát BPM, nhạc cụ, bố cục | Âm thanh game, nhạc nền video, audio branding |
| **Embeddings (Vector)** | `gemini-embedding-2`, `gemini-embedding-001`, `text-embedding-005`, `multimodalembedding@001` | Vector hóa văn bản, code, ảnh, audio, video, PDF vào cùng không gian vector | RAG, Semantic Search, Deduplication, Recommendation |
| **Model Garden (Partner & Open)** | Claude (Anthropic), Llama (Meta), DeepSeek, Qwen, Mistral, Gemma | Triển khai dạng MaaS (trả theo token) hoặc Self-deployed (vLLM), hỗ trợ chuẩn OpenAI API | Chiến lược Multi-model, tránh vendor lock-in, yêu cầu mô hình mã nguồn mở |

---

## 5. Gợi ý chọn nhanh tính năng theo bài toán (Decision Matrix)

| Nếu bài toán của bạn cần... | Tính năng Vertex AI nên dùng ngay | Không nên dùng |
| :--- | :--- | :--- |
| Trích xuất JSON chuẩn từ PDF / Ảnh / Hóa đơn | **Gemini Multimodal + `response_schema`** (xem [02](./02-text-multimodal-and-reasoning.md), [03](./03-structured-outputs-tools-and-code-execution.md)) | Dùng regex parse output text tự do |
| Hỏi đáp tài liệu nội bộ (< 100 trang, ít thay đổi) | **Context Caching** (xem [08](./08-performance-cost-and-model-garden.md)) | Dựng Vector DB phức tạp ngay từ đầu |
| Hỏi đáp kho tài liệu lớn (hàng nghìn file, cập nhật liên tục) | **Vertex AI RAG Engine** hoặc **Embeddings + Vector Search** (xem [06](./06-grounding-embeddings-rag-and-vector-search.md)) | Nhồi toàn bộ dữ liệu vào prompt mỗi request |
| Tra cứu thông tin mới nhất ngoài internet hoặc địa điểm | **Grounding with Google Search / Google Maps** (xem [06](./06-grounding-embeddings-rag-and-vector-search.md)) | Tự viết crawler + scraper thủ công |
| Tương tác giọng nói / camera hai chiều siêu mượt | **Gemini Live API (WebSocket)** (xem [04](./04-realtime-multimodal-live-api.md)) | Chắp vá STT → LLM → TTS tuần tự |
| Xử lý 10.000+ bản ghi offline (gắn nhãn, tóm tắt, dịch) | **Batch Prediction API** (xem [08](./08-performance-cost-and-model-garden.md)) | Chạy vòng lặp gọi online `generate_content` song song |
| Agent đa bước có gọi tool nội bộ + nhớ lịch sử người dùng | **ADK + Agent Engine (Sessions & Memory Bank)** (xem [07](./07-agents-adk-and-agent-engine.md)) | Tự nhét toàn bộ lịch sử chat vào 1 prompt không có state |
| Chặn người dùng tấn công prompt injection hoặc lộ thông tin nhạy cảm | **Model Armor + Safety Settings** (xem [09](./09-tuning-evaluation-security-and-mlops.md)) | Chỉ viết vài dòng cấm trong `system_instruction` |
