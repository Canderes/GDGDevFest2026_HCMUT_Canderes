# 01. Xác thực, Cấu hình Môi trường & Tích hợp SDK

Tài liệu này hướng dẫn cách thiết lập nền tảng kỹ thuật để kết nối code Python và TypeScript vào **Vertex AI API** theo chuẩn mới nhất của Google Cloud.

---

## 1. Lựa chọn SDK: Dùng Unified Google Gen AI SDK

Google đã hợp nhất toàn bộ thư viện gọi model tạo sinh (Gemini, Imagen, Veo, Embeddings, Live API, Caching, Batch) về **một bộ SDK duy nhất**:

| Ngôn ngữ | Package chính thức (NÊN DÙNG) | Package cũ (KHÔNG nên dùng cho code mới GenAI) |
| :--- | :--- | :--- |
| **Python** | `google-genai` (`from google import genai`) | `vertexai.generative_models` (trong `google-cloud-aiplatform`), `google-generativeai` |
| **TypeScript / Node.js** | `@google/genai` (`import { GoogleGenAI } from '@google/genai'`) | `@google-cloud/vertexai`, `@google/generative-ai` |

> **Khi nào vẫn cần `google-cloud-aiplatform` / `google-adk`?**
> - Dùng `google-genai` / `@google/genai` cho hầu hết tác vụ inference, multimodal, tools, grounding, caching, batch, embeddings, media, Live API.
> - Dùng thêm `google-adk` cho Agent Development Kit và các client chuyên biệt (như `google-cloud-discoveryengine`, `google-cloud-modelarmor`, hoặc `google-cloud-aiplatform` cho Vector Search / Classic ML Pipelines).

### Cài đặt

```bash
# Python (khuyến nghị Python 3.10+)
pip install --upgrade google-genai pydantic

# TypeScript / Node.js (khuyến nghị Node.js 20/22+)
npm install @google/genai zod
```

---

## 2. Hai chế độ xác thực Vertex AI

### Chế độ A: Standard Vertex AI (GCP Project + IAM / ADC) — *Khuyến nghị cho Production*

Đây là chế độ đầy đủ tính năng nhất, sử dụng **OAuth 2.0 / Application Default Credentials (ADC)** thay vì API key tĩnh.

**Yêu cầu trên Google Cloud:**
1. Bật API: `aiplatform.googleapis.com` (`gcloud services enable aiplatform.googleapis.com`).
2. Cấp quyền IAM tối thiểu cho tài khoản hoặc Service Account: `roles/aiplatform.user` (Vertex AI User). Nếu đọc/ghi file trên Cloud Storage, cấp thêm `roles/storage.objectViewer` / `roles/storage.objectAdmin`.

**Cách thiết lập credential theo môi trường chạy:**
- **Máy local dev:** Chạy một lần duy nhất:
  ```bash
  gcloud auth application-default login
  gcloud auth application-default set-quota-project YOUR_PROJECT_ID
  ```
- **Chạy trên GCP (Cloud Run, GKE, Compute Engine, Cloud Functions):** Tự động lấy danh tính từ Attached Service Account (Workload Identity) — **không cần file JSON key**.
- **Chạy ngoài GCP (AWS, Vercel, VPS, Docker tự host):** Dùng Workload Identity Federation (ưu tiên bảo mật) hoặc biến môi trường trỏ tới Service Account JSON key:
  ```bash
  export GOOGLE_APPLICATION_CREDENTIALS="/secure/path/service-account.json"
  ```

**Biến môi trường chuẩn (Unified SDK tự động đọc):**
```bash
export GOOGLE_GENAI_USE_VERTEXAI=true
export GOOGLE_CLOUD_PROJECT="your-gcp-project-id"
export GOOGLE_CLOUD_LOCATION="us-central1"   # hoặc "global" cho các model hỗ trợ global endpoint
```

> **Mẹo về `GOOGLE_CLOUD_LOCATION`:**
> - `global`: Định tuyến động tới cụm máy chủ có sẵn tài nguyên trên toàn cầu — giảm lỗi `429` và thường có model mới sớm nhất (như Gemini 3/4). Tuy nhiên **không đảm bảo Data Residency** và không hỗ trợ một số tính năng gắn vùng (như RAG Engine hoặc Tuned Models).
> - Regional (`us-central1`, `asia-southeast1`, `europe-west1`...): Khóa xử lý trong vùng chỉ định, cần thiết cho Data Residency, GCS bucket cùng vùng, RAG Engine, Fine-Tuning và Provisioned Throughput.

---

### Chế độ B: Vertex AI Express Mode (API Key) — *Nhanh cho Prototype / Hackathon*

**Vertex AI Express Mode** cho phép gọi Vertex AI bằng một **API Key** đơn giản mà chưa cần cấu hình IAM hay gắn thẻ thanh toán ngay lập tức.

| Khía cạnh | Express Mode (API Key) | Standard Vertex AI (IAM / ADC) |
| :--- | :--- | :--- |
| **Cách khởi tạo** | `vertexai=True, api_key="AQ.xxx..."` | `vertexai=True, project="...", location="..."` |
| **Thời hạn & Billing** | Dùng thử giới hạn thời gian (thường 90 ngày), cần gắn Billing để nâng cấp | Không hết hạn, thanh toán theo sử dụng / credit GCP |
| **Quota** | Hạn mức thấp hơn nhiều, dễ chạm `429` khi tải cao; giới hạn số lượng Agent Runtime | Quota cao, xin tăng hạn mức hoặc mua Provisioned Throughput |
| **Tính năng hỗ trợ** | Core Gemini API, Multimodal cơ bản, một phần Agent Studio / Sessions / Memory Bank | **Toàn bộ 100% tính năng** (GCS URI bảo mật IAM, Fine-tuning, VPC-SC, Model Armor, Batch lớn, Model Garden self-deploy...) |

> **Cảnh báo kỹ thuật quan trọng:**
> Không truyền đồng thời `api_key` cùng với `project`/`location` khi khởi tạo `genai.Client(vertexai=True, ...)` vì hai cơ chế xác thực này loại trừ lẫn nhau trong SDK. Nếu có `GOOGLE_API_KEY` lẫn trong `.env`, SDK có thể ưu tiên nhầm hoặc báo lỗi `401` — hãy tách rõ biến cấu hình!

---

## 3. Khởi tạo Client chuẩn Production trong Code

### Python (`google-genai`)

```python
import os
from google import genai
from google.genai import types

def create_vertex_client() -> genai.Client:
    """
    Khởi tạo client dùng chung cho toàn bộ ứng dụng (singleton).
    Hỗ trợ chuyển đổi linh hoạt giữa Standard IAM và Express Mode.
    """
    express_api_key = os.getenv("VERTEX_EXPRESS_API_KEY")

    if express_api_key:
        # Chế độ Express Mode (API Key)
        return genai.Client(
            vertexai=True,
            api_key=express_api_key,
            http_options=types.HttpOptions(api_version="v1"),
        )

    # Chế độ Standard Vertex AI (ADC / Service Account)
    return genai.Client(
        vertexai=True,
        project=os.environ["GOOGLE_CLOUD_PROJECT"],
        location=os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1"),
        http_options=types.HttpOptions(
            api_version="v1",
            timeout=60_000,  # milliseconds (60s)
        ),
    )

client = create_vertex_client()

# Gọi đồng bộ (Sync)
response = client.models.generate_content(
    model="gemini-2.5-flash",
    contents="Tóm tắt kiến trúc microservices trong 3 gạch đầu dòng.",
)
print(response.text)
```

**Gọi bất đồng bộ (Async — chuẩn cho FastAPI / asyncio):**

```python
import asyncio
from google import genai

client = genai.Client(
    vertexai=True,
    project="your-gcp-project-id",
    location="us-central1",
)

async def call_gemini_async(prompt: str) -> str:
    # Sử dụng namespace client.aio cho toàn bộ lời gọi async
    response = await client.aio.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
    )
    return response.text or ""

# asyncio.run(call_gemini_async("Xin chào Vertex AI"))
```

---

### TypeScript / Node.js (`@google/genai`)

```typescript
import { GoogleGenAI } from '@google/genai';

export function createVertexClient(): GoogleGenAI {
  const expressApiKey = process.env.VERTEX_EXPRESS_API_KEY;

  if (expressApiKey) {
    return new GoogleGenAI({
      vertexai: true,
      apiKey: expressApiKey,
    });
  }

  return new GoogleGenAI({
    vertexai: true,
    project: process.env.GOOGLE_CLOUD_PROJECT!,
    location: process.env.GOOGLE_CLOUD_LOCATION ?? 'us-central1',
    httpOptions: {
      apiVersion: 'v1',
      timeout: 60_000,
    },
  });
}

const ai = createVertexClient();

async function main() {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: 'Giải thích event loop trong Node.js ngắn gọn.',
  });

  console.log(response.text);
  console.log('Usage:', response.usageMetadata);
}

main().catch(console.error);
```

---

## 4. Đếm Token (`count_tokens`) & Kiểm soát Chi phí Trước khi Gọi

Vertex AI cung cấp API `count_tokens` (miễn phí gọi, không tính tiền inference) để kiểm tra độ dài prompt (bao gồm cả ảnh, PDF, audio, video) trước khi gửi request thật — cực kỳ hữu ích để chặn tràn context window hoặc ước lượng chi phí.

### Python
```python
token_info = client.models.count_tokens(
    model="gemini-2.5-flash",
    contents="Đoạn văn bản hoặc danh sách Part đa phương thức cần kiểm tra...",
)
print(f"Tổng số input token: {token_info.total_tokens}")
```

### TypeScript
```typescript
const tokenInfo = await ai.models.countTokens({
  model: 'gemini-2.5-flash',
  contents: 'Đoạn văn bản hoặc danh sách Part đa phương thức cần kiểm tra...',
});
console.log('Tổng số input token:', tokenInfo.totalTokens);
```

---

## 5. Xử lý Lỗi, Retry & Best Practices trong Backend

Các mã lỗi HTTP thường gặp nhất khi gọi Vertex AI API và cách xử lý trong code:

| Mã lỗi | Nguyên nhân phổ biến | Cách xử lý kỹ thuật |
| :--- | :--- | :--- |
| `400 INVALID_ARGUMENT` | Sai schema, vượt context window, truyền cả `thinking_budget` và `thinking_level`, định dạng MIME không hỗ trợ | Không retry; log payload và kiểm tra lại config / dùng `count_tokens` trước |
| `401 UNAUTHENTICATED` | Hết hạn OAuth token, thiếu `GOOGLE_GENAI_USE_VERTEXAI=true`, hoặc sai Express API key | Chạy lại `gcloud auth application-default login`, kiểm tra `GOOGLE_APPLICATION_CREDENTIALS` |
| `403 PERMISSION_DENIED` | Service Account thiếu role `roles/aiplatform.user`, chưa bật `aiplatform.googleapis.com`, hoặc chưa bật model trong Model Garden | Kiểm tra IAM binding và quyền đọc GCS bucket (`roles/storage.objectViewer`) nếu truyền `gs://` |
| `404 NOT_FOUND` | Sai `model` ID hoặc model chưa mở tại `location` đã chọn | Đổi sang `location="global"` hoặc `us-central1`, kiểm tra lại chính xác tên model |
| `429 RESOURCE_EXHAUSTED` | Vượt hạn mức RPM/TPM (Requests/Tokens Per Minute) hoặc tài nguyên vùng tạm hết | **Exponential Backoff + Jitter**; bật fallback region/model; cân nhắc Provisioned Throughput hoặc Batch API |
| `500 / 503 UNAVAILABLE` | Lỗi tạm thời phía server Google Cloud | Retry tự động với exponential backoff (tối đa 3–5 lần) |

### Mẫu Retry chuẩn (Python với `tenacity`)

```python
from tenacity import retry, stop_after_attempt, wait_exponential_jitter, retry_if_exception
from google.genai.errors import APIError

def is_retryable_error(exc: BaseException) -> bool:
    return isinstance(exc, APIError) and exc.code in (429, 500, 503, 504)

@retry(
    retry=retry_if_exception(is_retryable_error),
    wait=wait_exponential_jitter(initial=1, max=30),
    stop=stop_after_attempt(4),
)
def safe_generate(prompt: str):
    return client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
    )
```

---

## 6. Nguyên tắc bảo mật Credential trong kiến trúc Web/Mobile

- **KHÔNG BAO GIỜ** nhúng Express Mode API Key hoặc Service Account JSON vào code Frontend (React, Next.js client, Flutter, Android/iOS).
- Mọi lời gọi Vertex AI phải đi qua **Backend API Gateway / BFF** (FastAPI, NestJS, Next.js Route Handlers, Cloud Run) để:
  1. Giữ bí mật IAM/ADC credentials.
  2. Áp dụng rate limit theo user, kiểm tra quota và ghi log chi phí (`usageMetadata`).
  3. Chèn lớp lọc đầu vào/đầu ra (Model Armor / validation).
