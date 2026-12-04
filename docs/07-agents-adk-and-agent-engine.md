# 07. Xây dựng AI Agents với ADK & Vertex AI Agent Engine

Khi ứng dụng cần nhiều hơn một lời gọi LLM đơn lẻ — chẳng hạn **tự lập kế hoạch, phối hợp nhiều chuyên gia con (Multi-Agent), duy trì bộ nhớ dài hạn theo từng người dùng, kết nối MCP tools và chạy code phân tích dữ liệu an toàn** — Google cung cấp bộ đôi **Agent Development Kit (ADK)** và **Vertex AI Agent Engine**.

---

## 1. Kiến trúc tổng thể: ADK + Vertex AI Agent Engine

- **Agent Development Kit (`google-adk`):** Framework mã nguồn mở (code-first, Python/TypeScript/Java) giúp định nghĩa Agent, Sub-Agent, Workflow (Sequential / Parallel / Loop), Tools, Callbacks và kiểm thử cục bộ (`adk web`).
- **Vertex AI Agent Engine (Managed Runtime):** Nền tảng chạy agent trên Google Cloud (serverless/auto-scaling) đi kèm các dịch vụ quản lý trạng thái cấp doanh nghiệp:
  1. **Sessions:** Quản lý lịch sử hội thoại ngắn hạn và biến trạng thái (`session.state`) theo từng `app_name` / `user_id` / `session_id`.
  2. **Memory Bank:** Bộ nhớ dài hạn có trí tuệ — tự động trích xuất sự thật, sở thích, bối cảnh người dùng từ các phiên hội thoại cũ, hợp nhất và giải quyết mâu thuẫn (ví dụ người dùng đổi địa chỉ hay đổi stack công nghệ) mà bạn không cần tự thiết kế Vector DB cho memory.
  3. **Agent Engine Sandbox (Code Execution):** Môi trường thực thi code cách ly, **giữ trạng thái biến qua nhiều lượt (stateful)** và cho phép tải lên tập tin dữ liệu tới **100 MB** để phân tích (vượt xa built-in code execution thông thường).

```mermaid
flowchart TB
    User["Người dùng / Client App"] --> Runtime["Vertex AI Agent Engine (hoặc Cloud Run + ADK)"]

    subgraph ADK["Agent Development Kit (Orchestration)"]
        Root["Root Coordinator Agent"]
        Sub1["Research Sub-Agent\n(Google Search / RAG)"]
        Sub2["Data Analyst Sub-Agent\n(Sandbox Code Executor)"]
        Sub3["Action Sub-Agent\n(MCP / OpenAPI / Internal DB)"]
        Root --> Sub1
        Root --> Sub2
        Root --> Sub3
    end

    Runtime <--> ADK
    ADK <--> Sessions["Vertex AI Sessions\n(Short-term state & history)"]
    ADK <--> Memory["Vertex AI Memory Bank\n(Long-term user personalization)"]
    Sub2 <--> Sandbox["Agent Engine Sandbox\n(Isolated stateful Python/JS, files <= 100MB)"]
```

---

## 2. Cài đặt & Cấu trúc một Multi-Agent bằng ADK (Python)

```bash
pip install --upgrade google-adk google-genai
```

### Ví dụ: Hệ thống Multi-Agent (Coordinator + Chuyên gia RAG + Chuyên gia Code Sandbox)

```python
from google.adk.agents import LlmAgent, SequentialAgent
from google.adk.tools import google_search
from google.adk.code_executors.agent_engine_sandbox_code_executor import (
    AgentEngineSandboxCodeExecutor,
)

# 1. Định nghĩa Tool tùy chỉnh (Python function có type hints + docstring rõ ràng)
def query_sales_metrics(quarter: str) -> dict:
    """Lấy số liệu doanh thu theo quý từ kho dữ liệu nội bộ."""
    data = {
        "Q3-2026": {"revenue_usd": 1_250_000, "churn_rate": 0.032, "new_users": 4800},
        "Q4-2026": {"revenue_usd": 1_620_000, "churn_rate": 0.025, "new_users": 6100},
    }
    return data.get(quarter, {"error": "Không tìm thấy dữ liệu quý này"})

# 2. Sub-Agent chuyên tra cứu thông tin thị trường
research_agent = LlmAgent(
    name="market_researcher",
    model="gemini-2.5-flash",
    description="Chuyên tìm kiếm tin tức và xu hướng thị trường mới nhất qua Google Search.",
    instruction="Dùng công cụ tìm kiếm để thu thập thông tin khách quan, luôn dẫn nguồn.",
    tools=[google_search],
)

# 3. Sub-Agent chuyên chạy phân tích dữ liệu trong Sandbox cách ly
analyst_agent = LlmAgent(
    name="data_analyst",
    model="gemini-2.5-flash",
    description="Chuyên phân tích số liệu kinh doanh, tính tỉ lệ tăng trưởng và viết code Python.",
    instruction="Lấy số liệu bằng tool rồi dùng sandbox để tính toán chính xác.",
    tools=[query_sales_metrics],
    # Gắn Agent Engine Sandbox khi triển khai trên Vertex AI
    # code_executor=AgentEngineSandboxCodeExecutor(
    #     sandbox_resource_name="projects/PROJECT_ID/locations/us-central1/sandboxes/SANDBOX_ID"
    # ),
)

# 4. Root Agent điều phối (Delegation / Routing)
root_agent = LlmAgent(
    name="executive_assistant",
    model="gemini-2.5-pro",
    instruction=(
        "Bạn là trợ lý điều hành. Hãy điều phối nhiệm vụ tra cứu thị trường cho "
        "market_researcher và phân tích số liệu nội bộ cho data_analyst, sau đó tổng hợp báo cáo."
    ),
    sub_agents=[research_agent, analyst_agent],
)
```

---

## 3. Tích hợp Vertex AI Sessions & Memory Bank

Trong môi trường local, bạn có thể chạy giao diện test trực quan của ADK và nối thẳng vào Memory Bank trên Vertex AI:

```bash
export GOOGLE_GENAI_USE_VERTEXAI=true
export GOOGLE_CLOUD_PROJECT="your-gcp-project-id"
export GOOGLE_CLOUD_LOCATION="us-central1"

# Chạy UI debug & xem trace tool call từng bước ở localhost:8000
adk web ./agents_dir --memory_service_uri="agentengine://YOUR_AGENT_ENGINE_ID"
```

### Tích hợp trực tiếp bằng code với `Runner` (Python Backend)

```python
from google.adk.runners import Runner
from google.adk.sessions import VertexAiSessionService
from google.adk.memory import VertexAiMemoryBankService
from google.genai import types

PROJECT_ID = "your-gcp-project-id"
LOCATION = "us-central1"
AGENT_ENGINE_ID = "your-agent-engine-id"

session_service = VertexAiSessionService(
    project=PROJECT_ID,
    location=LOCATION,
)

memory_service = VertexAiMemoryBankService(
    project=PROJECT_ID,
    location=LOCATION,
    agent_engine_id=AGENT_ENGINE_ID,
)

runner = Runner(
    agent=root_agent,
    app_name="canderes_assistant",
    session_service=session_service,
    memory_service=memory_service,
)

async def chat_with_agent(user_id: str, session_id: str, message: str) -> str:
    user_content = types.Content(
        role="user",
        parts=[types.Part.from_text(text=message)],
    )
    final_text = ""
    async for event in runner.run_async(
        user_id=user_id,
        session_id=session_id,
        new_message=user_content,
    ):
        if event.is_final_response() and event.content:
            final_text = "".join(p.text for p in event.content.parts if p.text)
    return final_text
```

---

## 4. Kết nối MCP (Model Context Protocol) & OpenAPI Tools

ADK hỗ trợ kết nối trực tiếp tới các **MCP Server** (cả `stdio` cục bộ lẫn `SSE / Streamable HTTP` từ xa) và tự động sinh tool từ đặc tả **OpenAPI (Swagger)** — cho phép Agent tương tác với GitHub, Slack, PostgreSQL, Jira, Google Workspace mà không phải viết tay hàng chục wrapper function.

```python
from google.adk.tools.mcp_tool import McpToolset, StreamableHTTPConnectionParams

mcp_tools = McpToolset(
    connection_params=StreamableHTTPConnectionParams(
        url="https://internal-mcp.company.com/mcp",
        headers={"Authorization": "Bearer YOUR_SERVICE_TOKEN"},
    ),
    tool_filter=["search_tickets", "create_issue"],  # Chỉ mở đúng tool cần thiết (Least Privilege)
)
```

---

## 5. Các mẫu Workflow Agent định sẵn trong ADK

Không phải lúc nào cũng nên để LLM tự quyết định thứ tự chạy (dễ tốn token và thiếu ổn định). ADK cung cấp 3 loại **Deterministic Workflow Agents**:

1. **`SequentialAgent`:** Chạy lần lượt Agent A → Agent B → Agent C (VD: *Trích xuất yêu cầu → Sinh mã nguồn → Review bảo mật*), truyền kết quả qua `output_key` trong `session.state`.
2. **`ParallelAgent`:** Chạy đồng thời nhiều Agent độc lập để giảm tổng độ trễ (VD: *Tra cứu giá + Tra cứu đánh giá + Kiểm tra tồn kho cùng lúc*).
3. **`LoopAgent`:** Lặp tối đa `max_iterations` cho tới khi Agent kiểm duyệt (Critic/Verifier) gọi tool `escalate` báo đạt chuẩn (VD: *Viết bài → Chấm điểm rubric → Sửa lại cho tới khi đạt >= 9/10*).

---

## 6. Triển khai Production: Agent Engine vs. Cloud Run

| Tiêu chí | Deploy lên Vertex AI Agent Engine | Tự đóng gói Docker lên Cloud Run |
| :--- | :--- | :--- |
| **Ưu điểm** | Không cần quản lý HTTP server/Docker; tích hợp sẵn Tracing, Evaluation, Sessions, Memory Bank và Identity | Toàn quyền kiểm soát REST/WebSocket API, middleware auth (Firebase/Auth0/JWT), chi phí linh hoạt và dễ kết hợp Next.js/FastAPI có sẵn |
| **Khi nào chọn** | Khi muốn vận hành nhanh hệ thống Agent thuần túy gắn sâu với Google Cloud MLOps | Khi Agent là một module nằm bên trong Backend sản phẩm sẵn có (vẫn có thể gọi Vertex AI Sessions & Memory Bank qua SDK từ Cloud Run!) |
