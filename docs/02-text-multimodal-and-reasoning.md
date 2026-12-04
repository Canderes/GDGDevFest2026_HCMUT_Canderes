# 02. Xử lý Đa phương thức (Multimodal), Streaming & Suy luận sâu (Thinking)

Tài liệu này đi sâu vào lõi của **Gemini API trên Vertex AI**: sinh văn bản chất lượng cao, streaming phản hồi theo thời gian thực, xử lý đồng thời nhiều định dạng dữ liệu (Ảnh, PDF, Audio, Video) và điều khiển cơ chế suy luận nội bộ (**Thinking**).

---

## 1. Sinh văn bản, System Instructions & Streaming (SSE)

### Các tham số cấu hình quan trọng trong `GenerateContentConfig`
- `system_instruction`: Định nghĩa vai trò, quy tắc nghiệp vụ, giọng văn và ranh giới hành vi (tách biệt khỏi `contents` của người dùng).
- `temperature`: Độ ngẫu nhiên (`0.0` cho tác vụ trích xuất/phân loại cần ổn định; `0.7–1.0` cho sáng tạo). Lưu ý: trên các dòng Gemini 3+ bật Thinking, Google thường khuyến nghị giữ `temperature` ở mặc định (`1.0`) để tránh suy giảm khả năng suy luận.
- `max_output_tokens`: Giới hạn độ dài đầu ra (**lưu ý:** token suy nghĩ trong chế độ Thinking cũng tính vào ngân sách output).
- `stop_sequences`: Chuỗi ký tự dừng sinh văn bản ngay lập tức.

### Streaming phản hồi (Giảm Time-To-First-Token)

Trong các ứng dụng chat hoặc UI tương tác, luôn dùng streaming để đẩy từng chunk về client qua **Server-Sent Events (SSE)** hoặc **ReadableStream**.

#### Python (`google-genai`)
```python
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

stream = client.models.generate_content_stream(
    model="gemini-2.5-flash",
    contents="Thiết kế schema PostgreSQL cho hệ thống đặt vé sự kiện có hàng đợi chống quá tải.",
    config=types.GenerateContentConfig(
        system_instruction="Bạn là chuyên gia kiến trúc hệ thống. Trả lời ngắn gọn, tập trung vào SQL DDL và index.",
        temperature=0.2,
        max_output_tokens=2048,
    ),
)

for chunk in stream:
    if chunk.text:
        print(chunk.text, end="", flush=True)
```

#### TypeScript (`@google/genai`) — Sẵn sàng gắn vào Next.js / Express SSE
```typescript
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GOOGLE_CLOUD_PROJECT!,
  location: 'us-central1',
});

async function streamResponse() {
  const responseStream = await ai.models.generateContentStream({
    model: 'gemini-2.5-flash',
    contents: 'Thiết kế schema PostgreSQL cho hệ thống đặt vé sự kiện.',
    config: {
      systemInstruction: 'Bạn là chuyên gia kiến trúc hệ thống. Trả lời ngắn gọn kèm SQL DDL.',
      temperature: 0.2,
    },
  });

  for await (const chunk of responseStream) {
    if (chunk.text) {
      process.stdout.write(chunk.text);
    }
  }
}

streamResponse().catch(console.error);
```

---

## 2. Hội thoại nhiều lượt (Multi-turn Chat)

SDK hỗ trợ object `chats` giúp tự động lưu `history` (danh sách `user` và `model` turns). Tuy nhiên trong backend stateless (REST API / serverless), bạn thường tự lưu lịch sử trong Redis/PostgreSQL rồi truyền mảng `contents` vào `generate_content`.

```python
# Cách 1: Dùng Chat session quản lý history tự động (Stateful trong memory)
chat = client.chats.create(
    model="gemini-2.5-flash",
    config=types.GenerateContentConfig(
        system_instruction="Bạn là trợ lý kỹ thuật trả lời bằng tiếng Việt."
    ),
)
r1 = chat.send_message("Vertex AI hỗ trợ những loại embedding nào?")
r2 = chat.send_message("So sánh nhanh hai loại mới nhất.")

# Cách 2: Stateless (khuyến nghị cho REST backend) — tự truyền mảng history
history = [
    types.Content(role="user", parts=[types.Part.from_text(text="Xin chào")]),
    types.Content(role="model", parts=[types.Part.from_text(text="Chào bạn, tôi có thể giúp gì?")]),
    types.Content(role="user", parts=[types.Part.from_text(text="Tóm tắt về Context Caching")]),
]
resp = client.models.generate_content(model="gemini-2.5-flash", contents=history)
```

---

## 3. Xử lý Đa phương thức (Multimodal Input) trên Vertex AI

Gemini xử lý nguyên bản (native multimodal) **Văn bản, Hình ảnh, Tài liệu PDF, Âm thanh và Video** trong cùng một lời gọi API — không cần nối qua các pipeline OCR hay Speech-to-Text rời rạc.

### 3 cách đưa dữ liệu media vào Vertex AI API

| Phương thức | Giới hạn kỹ thuật | Khi nào nên dùng |
| :--- | :--- | :--- |
| **1. Google Cloud Storage URI (`gs://...`)** | Hỗ trợ file rất lớn (PDF hàng trăm trang, video dài tới nhiều giờ, audio dài); tổng request tới hàng GB qua tham chiếu URI | **Ưu tiên hàng đầu trên Vertex AI.** Không tốn băng thông upload qua app server; chỉ cần cấp quyền `Storage Object Viewer` cho Vertex AI Service Agent. |
| **2. Inline Bytes (`Part.from_bytes`)** | Tổng payload request tối đa ~20 MB (sau base64) | Ảnh nhỏ, đoạn ghi âm ngắn, file người dùng vừa upload trực tiếp lên RAM của backend. |
| **3. Public HTTPS URL / YouTube URL** | Phụ thuộc từng model và quyền truy cập công khai | Prototype nhanh với tài nguyên công khai (không dùng cho dữ liệu nội bộ riêng tư). |

### Định dạng MIME phổ biến được hỗ trợ
- **Ảnh:** `image/png`, `image/jpeg`, `image/webp`, `image/heic`, `image/heif`
- **Tài liệu:** `application/pdf`, `text/plain`, `text/csv`, `text/html`, `text/markdown`
- **Âm thanh:** `audio/mp3`, `audio/wav`, `audio/aac`, `audio/flac`, `audio/ogg`, `audio/webm`
- **Video:** `video/mp4`, `video/mpeg`, `video/mov`, `video/webm`, `video/avi`

### Ví dụ Code: Phân tích PDF + Ảnh + Video cùng lúc

#### Python (`google-genai`)
```python
from pathlib import Path
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

# 1. Đọc tài liệu PDF trực tiếp từ Google Cloud Storage (không tải về máy)
pdf_part = types.Part.from_uri(
    file_uri="gs://my-company-bucket/reports/q4-financial-report.pdf",
    mime_type="application/pdf",
)

# 2. Đọc ảnh cục bộ dạng inline bytes
image_bytes = Path("architecture-diagram.png").read_bytes()
image_part = types.Part.from_bytes(
    data=image_bytes,
    mime_type="image/png",
)

# 3. Đọc video từ GCS (có thể chỉ định cắt đoạn bằng VideoMetadata nếu cần)
video_part = types.Part(
    file_data=types.FileData(
        file_uri="gs://my-company-bucket/demos/product-walkthrough.mp4",
        mime_type="video/mp4",
    ),
    video_metadata=types.VideoMetadata(
        start_offset="10s",
        end_offset="120s",
        fps=1.0,  # Lấy mẫu 1 khung hình/giây để tiết kiệm token
    ),
)

response = client.models.generate_content(
    model="gemini-2.5-flash",
    contents=[
        pdf_part,
        image_part,
        "Đối chiếu biểu đồ kiến trúc với báo cáo PDF, liệt kê 3 rủi ro kỹ thuật lớn nhất kèm số trang.",
    ],
)
print(response.text)
```

#### TypeScript (`@google/genai`)
```typescript
import { GoogleGenAI } from '@google/genai';
import * as fs from 'fs';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GOOGLE_CLOUD_PROJECT!,
  location: 'us-central1',
});

async function analyzeMultimodal() {
  const imageBase64 = fs.readFileSync('invoice.jpg').toString('base64');

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: [
      {
        role: 'user',
        parts: [
          // Tham chiếu trực tiếp file trên Google Cloud Storage
          {
            fileData: {
              fileUri: 'gs://my-company-bucket/contracts/terms.pdf',
              mimeType: 'application/pdf',
            },
          },
          // Đính kèm ảnh inline base64
          {
            inlineData: {
              data: imageBase64,
              mimeType: 'image/jpeg',
            },
          },
          {
            text: 'Kiểm tra hóa đơn trong ảnh có khớp điều khoản thanh toán trong file PDF không.',
          },
        ],
      },
    ],
  });

  console.log(response.text);
}

analyzeMultimodal().catch(console.error);
```

> **Mẹo tối ưu chi phí Multimodal:**
> - Với **Video**: điều chỉnh `fps` thấp (ví dụ `0.5` hoặc `1.0`) cho video thuyết trình/màn hình tĩnh, và chỉ tăng `fps` cao khi cần đọc chuyển động nhanh.
> - Với **PDF**: Gemini đọc được cả bảng biểu, biểu đồ và chữ scan (OCR tự động), không cần tách text thủ công bằng PyPDF trước.
> - Nếu cùng một file PDF/Video lớn được hỏi đi hỏi lại nhiều lần, hãy kết hợp với **Context Caching** (xem [08-performance-cost-and-model-garden.md](./08-performance-cost-and-model-garden.md)).

---

## 4. Cơ chế Suy luận sâu (Thinking / Reasoning Models)

Các dòng Gemini hiện đại (từ Gemini 2.5 trở lên) tích hợp cơ chế **Thinking** — model sinh chuỗi suy luận nội bộ trước khi trả lời chính thức, giúp tăng vượt trội độ chính xác cho bài toán lập trình, toán học, lập kế hoạch và phân tích pháp lý/tài chính.

### Sự khác biệt kỹ thuật BẮT BUỘC lưu ý giữa các thế hệ model

| Thế hệ Model | Tham số trong `ThinkingConfig` | Giá trị hợp lệ | Lưu ý quan trọng |
| :--- | :--- | :--- | :--- |
| **Gemini 2.5 Series** (`gemini-2.5-pro`, `gemini-2.5-flash`) | `thinking_budget` (số nguyên) | `0` (tắt thinking trên Flash), `-1` (dynamic tự động), hoặc số nguyên giới hạn token (VD: `1024`, `8192`) | **Không** truyền `thinking_level` |
| **Gemini 3 / 3.x / 4 Series** (`gemini-3.8-flash`, `gemini-4-*`...) | `thinking_level` (chuỗi) | `'minimal'`, `'low'`, `'medium'`, `'high'`, `'xhigh'` (tùy dòng model) | **Không** truyền cùng lúc `thinking_budget` và `thinking_level` (API sẽ báo lỗi `400`) |

### Trích xuất Quá trình Suy luận (`include_thoughts=True`)

#### Python (`google-genai`)
```python
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="global")

# Ví dụ 1: Gemini 3+ / 4 dùng thinking_level
response_v3 = client.models.generate_content(
    model="gemini-3.8-flash",
    contents="Chứng minh độ phức tạp thời gian của thuật toán Union-Find với Path Compression và Union by Rank.",
    config=types.GenerateContentConfig(
        thinking_config=types.ThinkingConfig(
            thinking_level="high",
            include_thoughts=True,
        ),
    ),
)

# Ví dụ 2: Gemini 2.5 dùng thinking_budget
response_v25 = client.models.generate_content(
    model="gemini-2.5-flash",
    contents="Tối ưu truy vấn SQL tìm top 5 sản phẩm bán chạy mỗi danh mục.",
    config=types.GenerateContentConfig(
        thinking_config=types.ThinkingConfig(
            thinking_budget=4096,  # Đặt 0 nếu muốn tắt thinking để giảm tối đa độ trễ
            include_thoughts=True,
        ),
    ),
)

# Tách riêng phần suy luận (thought summary) và câu trả lời cuối
for part in response_v25.candidates[0].content.parts:
    if getattr(part, "thought", False):
        print("[THOUGHT SUMMARY]:", part.text)
    elif part.text:
        print("[FINAL ANSWER]:", part.text)

# Kiểm tra lượng token tiêu thụ cho thinking
print("Thoughts tokens:", response_v25.usage_metadata.thoughts_token_count)
```

#### TypeScript (`@google/genai`)
```typescript
const response = await ai.models.generateContent({
  model: 'gemini-2.5-flash',
  contents: 'Thiết kế thuật toán rate limiter phân tán dùng Redis Lua script.',
  config: {
    thinkingConfig: {
      thinkingBudget: 4096,
      includeThoughts: true,
    },
  },
});

const parts = response.candidates?.[0]?.content?.parts ?? [];
for (const part of parts) {
  if (part.thought) {
    console.log('[THOUGHT]:', part.text);
  } else if (part.text) {
    console.log('[ANSWER]:', part.text);
  }
}
```

### Lưu ý kỹ thuật về `thought_signature` trong Multi-turn & Function Calling
Khi bật Thinking trên Gemini 2.5/3+/4 và kết hợp với **Function Calling** hoặc hội thoại nhiều lượt tự quản lý lịch sử (`contents` array), API trả về trường mã hóa `thought_signature` trong các `Part` của model turn.
- **Quy tắc bắt buộc:** Khi gửi lại lịch sử model turn ở lượt tiếp theo (đặc biệt sau khi trả kết quả `function_response`), hãy **giữ nguyên toàn bộ object `Content` từ `response.candidates[0].content`** (đừng tự tạo lại object chỉ lấy mỗi `text` hay `function_call`), nhằm bảo toàn `thought_signature` cho mạch suy luận không bị đứt gãy hoặc bị API từ chối.
