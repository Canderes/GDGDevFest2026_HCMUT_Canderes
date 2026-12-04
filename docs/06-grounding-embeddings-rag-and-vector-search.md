# 06. Grounding, Embeddings, RAG Engine & Vector Search

Để xây dựng ứng dụng AI **không bịa đặt (hallucination)**, có khả năng truy xuất thông tin thời gian thực hoặc hỏi đáp chính xác trên dữ liệu nội bộ doanh nghiệp, Vertex AI cung cấp 4 lớp công cụ phối hợp chặt chẽ: **Grounding**, **Embeddings API**, **Vertex AI RAG Engine** và **Vector Search / Vertex AI Search**.

---

## 1. Grounding (Neo câu trả lời vào nguồn dữ liệu thực)

Vertex AI hỗ trợ 4 nguồn Grounding tích hợp trực tiếp trong tham số `tools` của `generate_content`:

1. **Grounding with Google Search (`google_search`):** Truy cập dữ liệu web thời gian thực của Google Search kèm danh sách nguồn trích dẫn (`grounding_metadata`).
2. **Grounding with Google Maps (`google_maps`):** Tra cứu địa điểm, khoảng cách, đánh giá, giờ mở cửa theo tọa độ (`lat_lng`) từ hệ sinh thái Google Maps.
3. **URL Context (`url_context`):** Cho phép Gemini trực tiếp tải và đọc nội dung từ các đường dẫn URL cụ thể được truyền trong prompt.
4. **Grounding with Enterprise Data (`vertex_ai_search` / `retrieval`):** Neo câu trả lời vào kho tài liệu nội bộ trên **Vertex AI Search (Discovery Engine)** hoặc **Vertex AI RAG Engine**.

### Code mẫu: Grounding with Google Search & Trích xuất Citations

#### Python (`google-genai`)
```python
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

response = client.models.generate_content(
    model="gemini-2.5-flash",
    contents="Tóm tắt các cập nhật nổi bật mới nhất về chuẩn Model Context Protocol (MCP).",
    config=types.GenerateContentConfig(
        tools=[types.Tool(google_search=types.GoogleSearch())],
        temperature=0.0,
    ),
)

print("Câu trả lời:", response.text)

# Trích xuất nguồn trích dẫn (Citations) & truy vấn tìm kiếm
grounding = response.candidates[0].grounding_metadata
if grounding:
    print("\nTruy vấn Google Search đã chạy:", grounding.web_search_queries)
    for chunk in grounding.grounding_chunks or []:
        if chunk.web:
            print(f"- {chunk.web.title}: {chunk.web.uri}")
```

#### TypeScript (`@google/genai`)
```typescript
const response = await ai.models.generateContent({
  model: 'gemini-2.5-flash',
  contents: 'Giá vàng SJC hôm nay biến động thế nào?',
  config: {
    tools: [{ googleSearch: {} }],
  },
});

console.log(response.text);
const metadata = response.candidates?.[0]?.groundingMetadata;
console.log('Queries:', metadata?.webSearchQueries);
console.log('Sources:', metadata?.groundingChunks?.map((c) => c.web?.uri));
```

> **Lưu ý tuân thủ (Grounding Display Requirements):** Khi bật Grounding with Google Search trong sản phẩm hướng tới người dùng cuối, Google yêu cầu hiển thị widget gợi ý tìm kiếm (`search_entry_point.rendered_content`) và link nguồn trích dẫn đi kèm theo điều khoản sử dụng.

---

## 2. Embeddings API (Text & Multimodal Vectorization)

Vertex AI cung cấp các mô hình chuyển đổi dữ liệu thành vector dày đặc (dense embeddings) phục vụ **Semantic Search, RAG, Phân cụm, Khử trùng lặp và Recommendation**:

| Model ID | Dữ liệu đầu vào | Chiều vector tối đa | Ghi chú kỹ thuật |
| :--- | :--- | :--- | :--- |
| **`gemini-embedding-2`** | Text, Ảnh, Audio, Video, PDF | Tới 3072 (hỗ trợ cắt giảm Matryoshka: 768 / 1536 / 3072) | Vector hóa **đa phương thức vào cùng một không gian vector** — tìm ảnh/video bằng câu truy vấn chữ! |
| **`gemini-embedding-001`** / **`text-embedding-005`** | Văn bản & mã nguồn | 768 – 3072 | Hỗ trợ `task_type` chuyên biệt để tăng độ chính xác retrieval |
| **`multimodalembedding@001`** | Text, Ảnh, Video | 1408 (hoặc 128, 256, 512) | Model đa phương thức thế hệ trước, ổn định rộng rãi |

### Các `task_type` quan trọng khi tạo Embedding
Luôn khai báo đúng `task_type` để tăng rõ rệt chất lượng tìm kiếm:
- `RETRIEVAL_DOCUMENT`: Khi index tài liệu vào Vector DB (kèm `title` nếu có).
- `RETRIEVAL_QUERY`: Khi vector hóa câu hỏi của người dùng để tìm kiếm.
- `CODE_RETRIEVAL_QUERY`: Khi tìm kiếm đoạn mã nguồn bằng ngôn ngữ tự nhiên.
- `SEMANTIC_SIMILARITY`: Khi so sánh độ tương đồng giữa 2 đoạn văn bản.
- `CLASSIFICATION` / `CLUSTERING`: Khi dùng vector làm đặc trưng cho bài toán phân loại/gom nhóm.

### Python (`google-genai`)
```python
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

# 1. Text Embeddings với task_type và cắt giảm chiều Matryoshka (768)
doc_embed = client.models.embed_content(
    model="gemini-embedding-001",
    contents=["Chính sách hoàn tiền cho đơn hàng điện tử trong vòng 14 ngày."],
    config=types.EmbedContentConfig(
        task_type="RETRIEVAL_DOCUMENT",
        output_dimensionality=768,
    ),
)
print("Vector length:", len(doc_embed.embeddings[0].values))

# 2. Multimodal Embeddings (Text + Ảnh vào chung một không gian vector)
mm_embed = client.models.embed_content(
    model="gemini-embedding-2",
    contents=[
        types.Part.from_uri(file_uri="gs://my-bucket/products/shoe-red.jpg", mime_type="image/jpeg")
    ],
    config=types.EmbedContentConfig(output_dimensionality=768),
)
```

### TypeScript (`@google/genai`)
```typescript
const result = await ai.models.embedContent({
  model: 'gemini-embedding-001',
  contents: ['Hướng dẫn cấu hình Cloud Run với VPC connector'],
  config: {
    taskType: 'RETRIEVAL_QUERY',
    outputDimensionality: 768,
  },
});

const vector = result.embeddings?.[0]?.values ?? [];
console.log('Embedding dimension:', vector.length);
```

---

## 3. Vertex AI RAG Engine (Managed RAG trọn gói)

**Vertex AI RAG Engine** là khung RAG được quản lý hoàn toàn (managed framework) giúp bạn không phải tự viết pipeline parse PDF, chia đoạn (chunking), gọi embedding, quản lý đồng bộ và truy vấn vector DB.

```mermaid
flowchart LR
    Sources["Nguồn dữ liệu\nGCS | Google Drive | SharePoint | Slack"] --> Parse["Document Parsing & Chunking\n(Layout Parser / Chunk size & overlap)"]
    Parse --> Embed["Embedding Model\n(text-embedding-005 / gemini-embedding)"]
    Embed --> Store["Vector Storage\n(RagManagedDb | Vector Search | Vertex AI Search | Pinecone/Weaviate)"]
    Query["User Query"] --> Retrieve["retrieveContexts API\n(hoặc gắn trực tiếp làm Tool của Gemini)"]
    Store --> Retrieve --> Gemini["Gemini GenerateContent\n(Có citations tài liệu nội bộ)"]
```

### Quy trình tích hợp RAG Engine trong code

1. **Tạo RAG Corpus** (chọn vector DB backend mặc định `RagManagedDb`, hoặc cắm Vertex AI Vector Search / Vertex AI Search / Pinecone).
2. **Import tài liệu** từ GCS (`gs://bucket/docs/*`) hoặc Google Drive (cấu hình `chunk_size`, `chunk_overlap`, và tùy chọn Layout Parser cho PDF nhiều bảng).
3. **Truy vấn theo 2 cách:**
   - **Cách A (Trực tiếp gắn làm Tool cho Gemini):** Truyền `retrieval=types.Retrieval(vertex_rag_store=...)` vào `generate_content` — Gemini tự động tìm ngữ cảnh và tổng hợp câu trả lời.
   - **Cách B (Gọi API `:retrieveContexts` độc lập):** Tự lấy danh sách đoạn văn bản (chunks + distance score) để rerank hoặc truyền qua pipeline agent tùy biến.

### Gắn RAG Corpus trực tiếp vào `google-genai` (Python)

```python
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

RAG_CORPUS_RESOURCE = "projects/your-project-id/locations/us-central1/ragCorpora/1234567890"

rag_tool = types.Tool(
    retrieval=types.Retrieval(
        vertex_rag_store=types.VertexRagStore(
            rag_resources=[
                types.VertexRagStoreRagResource(rag_corpus=RAG_CORPUS_RESOURCE)
            ],
            similarity_top_k=5,
            vector_distance_threshold=0.5,
        )
    )
)

response = client.models.generate_content(
    model="gemini-2.5-flash",
    contents="Quy trình xin nghỉ phép và thanh toán công tác phí của công ty là gì?",
    config=types.GenerateContentConfig(tools=[rag_tool]),
)
print(response.text)
```

### Gọi `:retrieveContexts` qua REST (Khi cần tự Rerank / Tự quản lý Prompt)

```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  "https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1:retrieveContexts" \
  -d '{
    "vertex_rag_store": {
      "rag_resources": {
        "rag_corpus": "projects/YOUR_PROJECT_ID/locations/us-central1/ragCorpora/YOUR_CORPUS_ID"
      },
      "vector_distance_threshold": 0.5
    },
    "query": {
      "text": "Chính sách bảo mật dữ liệu khách hàng",
      "rag_retrieval_config": { "top_k": 5 }
    }
  }'
```

---

## 4. So sánh 4 Kiến trúc Truy xuất Kiến thức trên Vertex AI

Chọn đúng công cụ giúp tiết kiệm hàng tuần lập trình và hàng nghìn USD chi phí vận hành:

| Kiến trúc | Quy mô phù hợp | Độ phức tạp triển khai | Điểm mạnh / Hạn chế |
| :--- | :--- | :--- | :--- |
| **1. Long Context + Context Caching** | < 500K tokens (~300–500 trang tài liệu), ít thay đổi | Rất thấp (không cần DB) | Độ chính xác hiểu toàn cục cao nhất; không cần chunking; không hợp với hàng chục nghìn tài liệu động |
| **2. Vertex AI RAG Engine** | Vài trăm tới hàng trăm nghìn tài liệu (PDF, Docs, Drive) | Thấp – Trung bình | Managed toàn bộ pipeline parse/chunk/embed/retrieve; hỗ trợ tùy biến chunking & reranking |
| **3. Vertex AI Search (Discovery Engine)** | Kho tri thức doanh nghiệp lớn, website, dữ liệu có cấu trúc + phân quyền ACL | Thấp (ít code, mạnh về Search UI/ACL) | Công nghệ tìm kiếm lõi của Google (Hybrid Search: BM25 + Semantic + Reranker + Access Control theo user) |
| **4. Tự build RAG (Embeddings + Vector Search / pgvector / Qdrant)** | Cần kiểm soát tuyệt đối hybrid filtering, metadata phức tạp, hàng triệu–tỷ vector | Cao | **Vertex AI Vector Search** (ScaNN) chịu tải hàng tỷ vector ở độ trễ mili-giây; với dự án nhỏ/hackathon, dùng `pgvector` (Cloud SQL/Supabase) + `gemini-embedding-001` sẽ rẻ và nhanh hơn nhiều |
