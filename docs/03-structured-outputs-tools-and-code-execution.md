# 03. Structured Outputs, Function Calling & Code Execution

Đây là 3 tính năng quan trọng nhất để biến mô hình ngôn ngữ (LLM) từ "chatbot sinh chữ tự do" thành **thành phần kỹ thuật có thể tích hợp chặt chẽ vào logic nghiệp vụ, cơ sở dữ liệu và hệ thống backend**.

---

## 1. Structured Outputs (Ép đầu ra JSON chuẩn Schema)

Vertex AI hỗ trợ **Constrained Decoding** thông qua `response_mime_type="application/json"` kết hợp `response_schema`. Ở tầng decoding, model bị ràng buộc về mặt toán học chỉ sinh ra các token hợp lệ theo JSON Schema đã khai báo — loại bỏ hoàn toàn lỗi thiếu dấu ngoặc, thừa markdown ` ```json ` hoặc sai tên trường.

### Các trường hợp dùng mạnh nhất trong code
- **Trích xuất dữ liệu (Extraction):** Parse hóa đơn PDF, CV, email hỗ trợ thành đối tượng DB.
- **Phân loại & Điều hướng (Intent Routing):** Ép trả về `Enum` xác định chính xác handler cần chạy.
- **Tạo payload UI/API (Generative UI):** Sinh dữ liệu biểu đồ, danh sách thẻ, bộ lọc truy vấn.

### Python (`google-genai` + `Pydantic`)

```python
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field
from google import genai
from google.genai import types

class Priority(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"

class TicketAnalysis(BaseModel):
    category: str = Field(description="Nhóm sự cố: billing, auth, performance, bug")
    priority: Priority
    affected_services: List[str] = Field(description="Danh sách service có liên quan")
    summary: str = Field(description="Tóm tắt sự cố dưới 25 từ")
    requires_human_escalation: bool
    suggested_sql_check: Optional[str] = None

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

response = client.models.generate_content(
    model="gemini-2.5-flash",
    contents="Khách hàng báo lỗi 504 Gateway Timeout khi thanh toán qua VNPay lúc 20:15, nhiều đơn bị treo trạng thái PENDING.",
    config=types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=TicketAnalysis,
        temperature=0.0,
    ),
)

# SDK tự động parse trực tiếp thành instance Pydantic (type-safe!)
ticket: TicketAnalysis = response.parsed
print(ticket.priority, ticket.affected_services)
```

### TypeScript (`@google/genai` + `Type` Schema / Zod)

```typescript
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GOOGLE_CLOUD_PROJECT!,
  location: 'us-central1',
});

interface TicketAnalysis {
  category: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  affectedServices: string[];
  summary: string;
  requiresHumanEscalation: boolean;
}

const ticketSchema = {
  type: Type.OBJECT,
  properties: {
    category: { type: Type.STRING, description: 'Nhóm sự cố: billing, auth, performance, bug' },
    priority: { type: Type.STRING, enum: ['low', 'medium', 'high', 'critical'] },
    affectedServices: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    summary: { type: Type.STRING },
    requiresHumanEscalation: { type: Type.BOOLEAN },
  },
  required: ['category', 'priority', 'affectedServices', 'summary', 'requiresHumanEscalation'],
};

async function analyzeTicket(input: string): Promise<TicketAnalysis> {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: input,
    config: {
      responseMimeType: 'application/json',
      responseSchema: ticketSchema,
      temperature: 0.0,
    },
  });

  // Luôn validate thêm bằng Zod nếu cần bảo đảm nghiệp vụ ở tầng runtime
  return JSON.parse(response.text!) as TicketAnalysis;
}
```

> **Lưu ý kỹ thuật về `response_schema`:**
> - Schema càng lớn/lồng sâu, thời gian biên dịch grammar lần đầu càng lâu; nên giữ schema gọn gàng, đặt tên trường rõ nghĩa và dùng `description` để định hướng ngữ nghĩa.
> - Hỗ trợ cả `text/x.enum` khi chỉ cần ép model chọn 1 giá trị trong danh sách `Enum` (rất nhanh và tiết kiệm output token).

---

## 2. Function Calling (Tool Use)

**Function Calling** cho phép bạn khai báo chữ ký các hàm/API nội bộ cho Gemini. Model **không tự chạy code của bạn**, mà trả về lời yêu cầu gọi hàm (`function_calls` gồm tên hàm + tham số JSON chuẩn). Backend của bạn thực thi hàm đó (query DB, gọi REST API, gửi email...) rồi gửi lại `function_response` để model tổng hợp câu trả lời cuối cùng.

```mermaid
sequenceDiagram
    participant U as User
    participant B as Backend App
    participant V as Vertex AI (Gemini)
    participant DB as Internal API / DB

    U->>B: "Đơn hàng #DH992 đang ở đâu và còn tồn kho mẫu áo X không?"
    B->>V: generate_content(prompt + FunctionDeclarations)
    V-->>B: function_calls: [get_order("DH992"), check_stock("X")] (Parallel)
    B->>DB: Thực thi song song 2 hàm nội bộ
    DB-->>B: Kết quả JSON thật từ hệ thống
    B->>V: generate_content(history + model_turn + function_responses)
    V-->>B: Câu trả lời tự nhiên dựa trên dữ liệu thật
    B-->>U: Trả kết quả cho người dùng
```

### Các chế độ điều khiển (`FunctionCallingConfigMode`)
- `AUTO` (mặc định): Model tự quyết định trả lời trực tiếp hay gọi một hoặc nhiều hàm (hỗ trợ **Parallel Function Calling**).
- `ANY`: **Bắt buộc** model phải gọi ít nhất một hàm trong `allowed_function_names` (rất hữu ích khi dùng model như bộ chuyển đổi ngôn ngữ tự nhiên → API call).
- `NONE`: Tắt gọi hàm dù đã khai báo `tools`.

### Python: Luồng Function Calling đầy đủ (Manual Loop — Chuẩn Production)

```python
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

# 1. Định nghĩa hàm nghiệp vụ thực tế trong backend
def get_order_status(order_id: str) -> dict:
    # Thực tế: query PostgreSQL / gọi Order Microservice
    return {"order_id": order_id, "status": "IN_TRANSIT", "eta": "2026-12-06"}

def check_inventory(sku: str) -> dict:
    return {"sku": sku, "in_stock": 14, "warehouse": "HCM-01"}

TOOL_REGISTRY = {
    "get_order_status": get_order_status,
    "check_inventory": check_inventory,
}

# 2. Khai báo FunctionDeclarations gửi lên Vertex AI
tools = [
    types.Tool(
        function_declarations=[
            types.FunctionDeclaration(
                name="get_order_status",
                description="Tra cứu trạng thái vận chuyển của đơn hàng theo mã đơn.",
                parameters=types.Schema(
                    type=types.Type.OBJECT,
                    properties={
                        "order_id": types.Schema(type=types.Type.STRING, description="Mã đơn hàng, VD: DH992"),
                    },
                    required=["order_id"],
                ),
            ),
            types.FunctionDeclaration(
                name="check_inventory",
                description="Kiểm tra số lượng tồn kho sản phẩm theo mã SKU.",
                parameters=types.Schema(
                    type=types.Type.OBJECT,
                    properties={
                        "sku": types.Schema(type=types.Type.STRING, description="Mã SKU sản phẩm"),
                    },
                    required=["sku"],
                ),
            ),
        ]
    )
]

# 3. Vòng lặp xử lý tool call (hỗ trợ multi-step và parallel calls)
contents = [
    types.Content(
        role="user",
        parts=[types.Part.from_text(text="Kiểm tra giúp mình đơn DH992 và tồn kho mã SKU-A10.")],
    )
]

for _ in range(5):  # Giới hạn số vòng lặp để tránh infinite loop
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=contents,
        config=types.GenerateContentConfig(
            tools=tools,
            tool_config=types.ToolConfig(
                function_calling_config=types.FunctionCallingConfig(mode="AUTO")
            ),
        ),
    )

    if not response.function_calls:
        print("Final Answer:", response.text)
        break

    # QUAN TRỌNG: Giữ nguyên toàn bộ model content (bảo toàn thought_signature nếu bật Thinking)
    contents.append(response.candidates[0].content)

    # Thực thi tất cả function calls mà model yêu cầu
    response_parts = []
    for fc in response.function_calls:
        fn = TOOL_REGISTRY[fc.name]
        result = fn(**dict(fc.args))
        response_parts.append(
            types.Part.from_function_response(name=fc.name, response={"result": result})
        )

    contents.append(types.Content(role="user", parts=response_parts))
```

> **Tip về Automatic Function Calling (Python SDK):**
> Trong Python `google-genai`, bạn cũng có thể truyền trực tiếp hàm Python (có type hints & docstring) vào `tools=[get_order_status, check_inventory]` để SDK tự sinh schema và tự động thực thi vòng lặp. Tuy nhiên trong hệ thống production có phân quyền user, kiểm tra quyền ghi DB, hoặc human-in-the-loop xác nhận hành động nguy hiểm (như xóa dữ liệu / chuyển tiền), **luôn dùng Manual Loop** để kiểm soát chặt chẽ.

### TypeScript (`@google/genai`)

```typescript
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GOOGLE_CLOUD_PROJECT!,
  location: 'us-central1',
});

const getOrderStatusDecl: FunctionDeclaration = {
  name: 'get_order_status',
  description: 'Tra cứu trạng thái vận chuyển theo mã đơn hàng.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      orderId: { type: Type.STRING, description: 'Mã đơn hàng' },
    },
    required: ['orderId'],
  },
};

async function runToolFlow() {
  const contents: any[] = [
    { role: 'user', parts: [{ text: 'Đơn hàng DH992 giao tới đâu rồi?' }] },
  ];

  const firstResp = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents,
    config: {
      tools: [{ functionDeclarations: [getOrderStatusDecl] }],
    },
  });

  if (firstResp.functionCalls && firstResp.functionCalls.length > 0) {
    // Giữ nguyên model turn
    contents.push(firstResp.candidates![0].content);

    const fnParts = firstResp.functionCalls.map((call) => {
      // Thực thi hàm nội bộ của bạn
      const result = { orderId: call.args?.orderId, status: 'DELIVERING', eta: 'Hôm nay 17:00' };
      return {
        functionResponse: {
          name: call.name!,
          response: { result },
        },
      };
    });

    contents.push({ role: 'user', parts: fnParts });

    const finalResp = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
      config: { tools: [{ functionDeclarations: [getOrderStatusDecl] }] },
    });

    console.log(finalResp.text);
  }
}

runToolFlow().catch(console.error);
```

---

## 3. Code Execution (Sandbox Python tích hợp sẵn trong Gemini)

Khi bật tool `code_execution`, Vertex AI cấp cho Gemini một **môi trường Python cách ly (sandbox)** ngay phía máy chủ Google. Model có thể tự viết code Python, chạy thử, đọc stdout/stderr, sửa lỗi nếu gặp exception và trả về kết quả chính xác — loại bỏ điểm yếu tính toán số học/thống kê của LLM.

### Đặc điểm kỹ thuật của Built-in Code Execution
- **Thư viện cài sẵn:** `numpy`, `pandas`, `scipy`, `matplotlib`, `sympy`, `scikit-learn`...
- **Không có Internet outbound:** Đảm bảo an toàn, không thể gọi HTTP ra ngoài.
- **Đầu ra phong phú:** Ngoài văn bản, code có thể sinh biểu đồ ảnh (trả về trong `inline_data`).
- **Phù hợp với:** Tính toán tài chính/lãi kép, phân tích file CSV/JSON nhỏ, xác minh công thức toán học, vẽ biểu đồ động.
- *(Nếu cần sandbox giữ state qua nhiều lượt, cài package tùy chỉnh hoặc xử lý file tới 100MB, hãy dùng **Agent Engine Sandbox Code Execution** ở tài liệu [07-agents-adk-and-agent-engine.md](./07-agents-adk-and-agent-engine.md)).*

### Python (`google-genai`)
```python
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

response = client.models.generate_content(
    model="gemini-2.5-flash",
    contents="Tính tổng 100 số nguyên tố đầu tiên và tính độ lệch chuẩn của dãy đó bằng Python.",
    config=types.GenerateContentConfig(
        tools=[types.Tool(code_execution=types.ToolCodeExecution())],
    ),
)

for part in response.candidates[0].content.parts:
    if part.executable_code:
        print("=== CODE MODEL VIẾT ===")
        print(part.executable_code.code)
    if part.code_execution_result:
        print("=== KẾT QUẢ CHẠY SANDBOX ===")
        print(part.code_execution_result.outcome, part.code_execution_result.output)
    if part.text:
        print("=== GIẢI THÍCH ===")
        print(part.text)
```

### TypeScript (`@google/genai`)
```typescript
const response = await ai.models.generateContent({
  model: 'gemini-2.5-flash',
  contents: 'Tính giá trị tương lai (FV) của khoản đầu tư 10 triệu/tháng trong 15 năm với lãi suất 8%/năm ghép lãi hàng tháng.',
  config: {
    tools: [{ codeExecution: {} }],
  },
});

for (const part of response.candidates?.[0]?.content?.parts ?? []) {
  if (part.executableCode) console.log('Code:\n', part.executableCode.code);
  if (part.codeExecutionResult) console.log('Output:\n', part.codeExecutionResult.output);
  if (part.text) console.log('Text:\n', part.text);
}
```
