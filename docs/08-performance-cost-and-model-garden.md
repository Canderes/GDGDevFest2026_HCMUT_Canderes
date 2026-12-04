# 08. Tối ưu Chi phí & Hiệu năng: Context Caching, Batch API & Model Garden

Khi ứng dụng vượt qua giai đoạn demo để phục vụ người dùng thật hoặc xử lý tập dữ liệu lớn, **chi phí token, độ trễ (TTFT), giới hạn quota (`429`) và bài toán đa mô hình** sẽ quyết định tính khả thi của sản phẩm. Tài liệu này tổng hợp 4 tính năng trọng yếu của Vertex AI cho bài toán đó.

---

## 1. Context Caching (Giảm tới 75–90% chi phí Input Token & Giảm TTFT)

Khi nhiều request lặp lại cùng một phần ngữ cảnh rất lớn (System Instruction dài, toàn bộ codebase, tài liệu quy chuẩn 200 trang, video 1 tiếng, hoặc bộ ví dụ few-shot), thay vì tính lại ma trận KV-Attention từ đầu ở mỗi request, Vertex AI cho phép lưu trạng thái tiền xử lý trên bộ nhớ máy chủ.

### So sánh Implicit Caching vs. Explicit Caching

| Loại Cache | Cách hoạt động | Kiểm soát chi phí | Khi nào dùng |
| :--- | :--- | :--- | :--- |
| **Implicit Caching (Tự động)** | Mặc định bật trên các dòng Gemini mới (2.5/3+/4). Khi hệ thống phát hiện tiền tố (prefix) prompt trùng khớp vượt ngưỡng tối thiểu, tự động áp dụng giảm giá input token | Không mất phí lưu trữ (`storage fee = 0`), nhưng cache hit là *best-effort* (không cam kết 100%) | Mọi ứng dụng! **Mẹo code:** Luôn đặt phần nội dung tĩnh (system prompt, tài liệu chung, tool schema) ở **đầu** prompt và phần câu hỏi biến thiên của user ở **cuối** để tối đa hóa tỷ lệ cache hit. |
| **Explicit Caching (`caches.create`)** | Chủ động tạo resource cache với thời gian sống `ttl` (VD: `3600s`) và gắn `cached_content=cache.name` vào mỗi request | Cam kết 100% cache hit & giảm giá sâu; tính thêm một khoản phí lưu trữ nhỏ theo `token × giờ` | Khi chắc chắn cùng 1 ngữ cảnh lớn (>= ngưỡng tối thiểu, thường từ 1K–32K tokens tùy model) được truy vấn **nhiều lần liên tiếp** trong khoảng thời gian ngắn. |

### Code mẫu: Explicit Context Caching

#### Python (`google-genai`)
```python
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

# 1. Tạo Explicit Cache cho tài liệu lớn trên GCS
cache = client.caches.create(
    model="gemini-2.5-flash",
    config=types.CreateCachedContentConfig(
        display_name="api-spec-and-codebase-cache",
        system_instruction="Bạn là kiến trúc sư giải pháp. Chỉ trả lời dựa trên tài liệu kỹ thuật đã cung cấp.",
        contents=[
            types.Content(
                role="user",
                parts=[
                    types.Part.from_uri(
                        file_uri="gs://my-bucket/docs/enterprise-architecture-manual.pdf",
                        mime_type="application/pdf",
                    )
                ],
            )
        ],
        ttl="3600s",  # Tồn tại 1 giờ (có thể gia hạn bằng client.caches.update)
    ),
)

# 2. Tái sử dụng cache cho hàng trăm truy vấn khác nhau
response = client.models.generate_content(
    model="gemini-2.5-flash",
    contents="Tóm tắt chuẩn xác thực OAuth2 giữa Service A và Service B trong tài liệu.",
    config=types.GenerateContentConfig(
        cached_content=cache.name,
    ),
)

print(response.text)
print("Cached tokens hit:", response.usage_metadata.cached_content_token_count)

# 3. Xóa cache chủ động khi không dùng nữa để dừng tính phí lưu trữ
# client.caches.delete(name=cache.name)
```

#### TypeScript (`@google/genai`)
```typescript
const cache = await ai.caches.create({
  model: 'gemini-2.5-flash',
  config: {
    displayName: 'manual-cache',
    systemInstruction: 'Chỉ trả lời dựa trên tài liệu được cung cấp.',
    contents: [
      {
        role: 'user',
        parts: [
          {
            fileData: {
              fileUri: 'gs://my-bucket/docs/enterprise-architecture-manual.pdf',
              mimeType: 'application/pdf',
            },
          },
        ],
      },
    ],
    ttl: '3600s',
  },
});

const response = await ai.models.generateContent({
  model: 'gemini-2.5-flash',
  contents: 'Liệt kê toàn bộ endpoint bị đánh dấu deprecated.',
  config: {
    cachedContent: cache.name,
  },
});

console.log(response.text);
console.log('Cached tokens:', response.usageMetadata?.cachedContentTokenCount);
```

---

## 2. Batch Prediction API (Xử lý hàng loạt, giảm ~50% chi phí)

Khi bạn cần xử lý **hàng nghìn đến hàng triệu yêu cầu không đòi hỏi trả lời tức thì** (VD: trích xuất thông tin từ 50.000 hóa đơn cũ, dịch toàn bộ catalog sản phẩm, sinh dataset đánh giá, phân tích cảm xúc bình luận), hãy dùng **Batch Prediction API**:

- **Giảm ~50% chi phí token** so với gọi online `generate_content`.
- **Không chiếm dụng quota RPM/TPM** của luồng traffic người dùng trực tuyến.
- **Đầu vào & Đầu ra linh hoạt:** Nhận file **JSONL trên GCS (`gs://...`)** hoặc **bảng BigQuery (`bq://project.dataset.table`)** và xuất kết quả ngược lại GCS / BigQuery (thường hoàn tất trong vòng 24 giờ, thực tế đa số job nhỏ xong trong vài phút).
- **Hỗ trợ cả Context Caching** (`cachedContent` trong từng dòng JSONL) và cả các model đối tác như Claude trên Vertex AI.

### Định dạng file JSONL đầu vào (`input.jsonl` trên GCS)

```json
{"request": {"contents": [{"role": "user", "parts": [{"text": "Phân loại cảm xúc đánh giá sau sang JSON: Giao hàng nhanh, đóng gói kỹ."}]}]}}
{"request": {"contents": [{"role": "user", "parts": [{"text": "Phân loại cảm xúc đánh giá sau sang JSON: Sản phẩm lỗi pin ngay ngày đầu."}]}]}}
```

### Khởi chạy Batch Job (Python `google-genai`)

```python
import time
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

batch_job = client.batches.create(
    model="gemini-2.5-flash",
    src="gs://my-batch-bucket/inputs/reviews_2026.jsonl",  # Hoặc "bq://project.dataset.input_table"
    config=types.CreateBatchJobConfig(
        dest="gs://my-batch-bucket/outputs/reviews_2026_out/",
        display_name="classify-reviews-batch",
    ),
)

print(f"Đã tạo Batch Job: {batch_job.name} | Trạng thái: {batch_job.state}")

# Kiểm tra trạng thái job (nên chạy bằng Cloud Scheduler / Webhook / Worker)
job_status = client.batches.get(name=batch_job.name)
print("Current state:", job_status.state)
```

---

## 3. Quản lý Hiệu năng & Quota: Global Endpoint vs. Provisioned Throughput

1. **Dynamic Shared Quota (Pay-as-you-go mặc định):** Trả tiền theo từng token sử dụng, chia sẻ bể tài nguyên vùng. Để giảm tối đa lỗi `429 RESOURCE_EXHAUSTED` khi traffic tăng đột biến, ưu tiên dùng `location="global"` nếu dự án không bắt buộc khóa vùng dữ liệu.
2. **Provisioned Throughput (Băng thông đặt riêng):** Mua cố định công suất xử lý (tính theo **GSU — Generative AI Scale Units** theo tuần/tháng/năm) tại một region cụ thể để cam kết 100% băng thông và độ trễ ổn định cho ứng dụng mission-critical.

---

## 4. Vertex AI Model Garden & OpenAI-Compatible Endpoints

Một lợi thế lớn của Vertex AI là bạn **không bị khóa chặt vào duy nhất họ model Gemini**. Thông qua **Vertex AI Model Garden**, bạn có thể truy cập hàng trăm mô hình khác trên cùng một hóa đơn GCP, cùng lớp bảo mật IAM & VPC:

### 3 mô hình triển khai trên Model Garden
1. **Google First-Party Models:** Gemini, Imagen, Veo, Lyria, Embeddings.
2. **Partner & Open Models dạng MaaS (Model-as-a-Service — Serverless trả theo token):**
   - **Anthropic Claude** (Claude Sonnet / Opus / Haiku — gọi qua SDK `anthropic[vertex]` như `AnthropicVertex`, bật 1 lần trong Model Garden Console).
   - **Meta Llama, Mistral, DeepSeek, Qwen, AI21...** (gọi serverless theo token mà không phải tự thuê GPU).
3. **Self-Deployed Open Weights (One-click deploy trên GPU/TPU):** Triển khai các model mở (Gemma, Llama, Qwen, Whisper, Flux...) bằng engine tối ưu sẵn (**vLLM / TGI / SGLang**) ra Vertex AI Endpoint riêng để toàn quyền kiểm soát phần cứng và tinh chỉnh sâu.

### Gọi Model trên Vertex AI bằng OpenAI SDK chuẩn (Không cần viết lại code!)

Vertex AI cung cấp **OpenAI-Compatible Chat Completions Endpoint** cho cả Gemini và nhiều model MaaS/self-deployed (như Llama, Qwen, DeepSeek) — cực kỳ tiện lợi khi tích hợp vào các thư viện/ứng dụng đã viết sẵn theo chuẩn OpenAI (`openai` SDK, LangChain, LiteLLM, Vercel AI SDK):

#### Python (`openai` SDK + Google Auth)
```python
import google.auth
import google.auth.transport.requests
from openai import OpenAI

PROJECT_ID = "your-gcp-project-id"
LOCATION = "us-central1"

# Lấy OAuth2 Access Token từ Application Default Credentials (lưu ý: token hết hạn sau ~1 giờ, cần refresh định kỳ)
credentials, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
credentials.refresh(google.auth.transport.requests.Request())

client = OpenAI(
    base_url=f"https://{LOCATION}-aiplatform.googleapis.com/v1/projects/{PROJECT_ID}/locations/{LOCATION}/endpoints/openapi",
    api_key=credentials.token,
)

completion = client.chat.completions.create(
    model="google/gemini-2.5-flash",  # Hoặc model MaaS khác trên Model Garden (VD: meta/llama-3.3-70b-instruct-maas)
    messages=[
        {"role": "system", "content": "Bạn là chuyên gia DevOps."},
        {"role": "user", "content": "Viết Dockerfile multi-stage gọn nhẹ cho ứng dụng Node.js TypeScript."},
    ],
)

print(completion.choices[0].message.content)
```

> **Lưu ý quan trọng về Token Refresh với OpenAI SDK:**
> `credentials.token` chỉ có hiệu lực tối đa 60 phút. Trong backend chạy lâu dài, hãy kiểm tra `if not credentials.valid: credentials.refresh(...)` trước khi tạo/gọi client hoặc dùng custom HTTP auth hook của `httpx` để tự động làm mới token.
