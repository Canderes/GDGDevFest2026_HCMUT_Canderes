# 09. Fine-Tuning, Evaluation, Bảo mật (Model Armor) & Giới hạn Kỹ thuật

Tài liệu cuối cùng này tập trung vào giai đoạn **nâng cao chất lượng, kiểm thử tự động, bảo vệ an toàn ứng dụng (AI Security)** và tổng kết các **giới hạn thực tế / anti-patterns** mà kỹ sư phần mềm cần biết trước khi đưa Vertex AI vào sản phẩm.

---

## 1. Supervised Fine-Tuning (SFT) trên Vertex AI

### Khi nào NÊN và KHÔNG NÊN Fine-Tune?

Thực hiện đúng thứ tự tối ưu (từ rẻ/nhanh tới đắt/sâu):
1. **Prompt Engineering + Few-shot + Structured Outputs** → Giải quyết ~70% bài toán.
2. **RAG / Grounding / Context Caching** → Khi model thiếu *kiến thức mới* hoặc *dữ liệu nội bộ* (Fine-tuning **KHÔNG** dùng để nhồi nhét kiến thức hay thay đổi!).
3. **Supervised Fine-Tuning (SFT)** → Dùng khi cần:
   - Dạy model **phong cách, giọng điệu, format đầu ra đặc thù** nhất quán tuyệt đối mà prompt dài vẫn khó giữ ổn định.
   - **Distillation (Chưng cất):** Dùng output chất lượng cao của `gemini-2.5-pro` / `gemini-4` để fine-tune lại model nhỏ (`gemini-2.5-flash` / `flash-lite`) giúp giảm mạnh độ trễ và chi phí inference ở quy mô lớn.
   - Nâng độ chính xác trên tác vụ chuyên ngành hẹp (y tế, pháp lý, phân loại mã lỗi nội bộ) với vài trăm đến vài nghìn mẫu chất lượng cao.

### Định dạng Dataset JSONL cho SFT (Lưu trên GCS)

```json
{"contents": [{"role": "user", "parts": [{"text": "Phân tích log: ERR_CONN_RESET upstream=payment-svc"}]}, {"role": "model", "parts": [{"text": "{\"severity\":\"P1\",\"owner\":\"payments-team\",\"action\":\"check_circuit_breaker\"}"}]}]}
```

### Khởi chạy Fine-Tuning Job bằng `google-genai` (Python)

```python
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

tuning_job = client.tunings.tune(
    base_model="gemini-2.5-flash",
    training_dataset=types.TuningDataset(
        gcs_uri="gs://my-tuning-bucket/datasets/sft_train.jsonl",
    ),
    config=types.CreateTuningJobConfig(
        tuned_model_display_name="incident-triage-flash-v1",
        epoch_count=3,
        learning_rate_multiplier=1.0,
        validation_dataset=types.TuningDataset(
            gcs_uri="gs://my-tuning-bucket/datasets/sft_val.jsonl",
        ),
    ),
)

print("Tuning Job started:", tuning_job.name)

# Khi tuning_job.state == JOB_STATE_SUCCEEDED:
# Gọi tuned model như model bình thường bằng endpoint resource name:
# response = client.models.generate_content(
#     model=tuning_job.tuned_model.endpoint,
#     contents="Phân tích log: ERR_TIMEOUT upstream=auth-svc",
# )
```

---

## 2. Gen AI Evaluation Service (Đánh giá tự động cho CI/CD)

Thay vì "nhìn bằng mắt thường thấy ổn" mỗi khi sửa prompt hoặc đổi phiên bản model, **Vertex AI Gen AI Evaluation Service** cho phép chấm điểm định lượng cả **LLM đơn lẻ** lẫn **Multi-step Agent**:

### Các loại chỉ số (Metrics) hỗ trợ
1. **Model-based Metrics (LLM-as-a-Judge):**
   - *Pointwise (Chấm từng câu trả lời theo thang điểm & rubric tùy biến):* Groundedness (bám sát ngữ cảnh RAG), Instruction Following, Coherence, Fluency, Safety, Question Answering Quality.
   - *Pairwise (So sánh A/B):* So sánh trực tiếp Model/Prompt A với B (VD: `gemini-2.5-flash` vs `gemini-3.8-flash`) để tính tỷ lệ thắng (win rate).
2. **Computation-based Metrics (Định lượng toán học):** Exact Match, ROUGE, BLEU, JSON Schema validity.
3. **Agent Trajectory Evaluation:** Đánh giá xem Agent có chọn đúng thứ tự công cụ (`trajectory_exact_match`, `trajectory_in_order_match`, `trajectory_precision/recall`) và truyền đúng tham số tool hay không — cực kỳ quan trọng để tránh lỗi hồi quy (regression) cho hệ thống Agent.

### Quy trình tích hợp Eval vào vòng đời phát triển
1. Thu thập bộ **Golden Dataset** (50–200 test case tiêu biểu, gồm cả edge cases & adversarial prompts).
2. Mỗi PR thay đổi `system_instruction`, schema, chunking RAG hoặc nâng cấp model → chạy batch Eval trên Vertex AI.
3. Chặn merge nếu điểm Groundedness hoặc Tool Trajectory Recall tụt dưới ngưỡng cho phép.

---

## 3. Bảo mật & Guardrails: Safety Settings + Model Armor

### Lớp 1: Safety Settings tích hợp trong Gemini API
Kiểm soát ngưỡng chặn nội dung độc hại (`HARM_CATEGORY_HATE_SPEECH`, `HARM_CATEGORY_HARASSMENT`, `HARM_CATEGORY_SEXUALLY_EXPLICIT`, `HARM_CATEGORY_DANGEROUS_CONTENT`) ngay trong `GenerateContentConfig`:

```python
from google.genai import types

safety_settings = [
    types.SafetySetting(
        category=types.HarmCategory.HARM_CATEGORY_HATE_SPEECH,
        threshold=types.HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
    ),
    types.SafetySetting(
        category=types.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
        threshold=types.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
    ),
]
```

### Lớp 2: Model Armor (AI Firewall chuyên dụng — Model-Agnostic)
`system_instruction` không bao giờ đủ sức chống **Prompt Injection** hay **Jailbreak**. **Google Cloud Model Armor** hoạt động như một tường lửa độc lập (dùng được cho Gemini, Claude, Llama hoặc bất kỳ LLM nào) kiểm duyệt cả **Prompt đầu vào** (`sanitizeUserPrompt`) và **Response đầu ra** (`sanitizeModelResponse`):

- **Phát hiện Prompt Injection & Jailbreak:** Ngăn người dùng lừa model tiết lộ system prompt hoặc gọi trái phép tool nội bộ.
- **Sensitive Data Protection (SDP / DLP):** Tự động phát hiện và che giấu/chặn thông tin định danh cá nhân (PII: số CCCD, thẻ tín dụng, email, số điện thoại, API key) trước khi dữ liệu kịp gửi tới model hoặc trả ra cho người dùng.
- **Malicious URL Detection:** Quét và chặn đường link lừa đảo/mã độc trong nội dung sinh ra.
- **Harmful Content Filtering:** Kiểm duyệt nhất quán theo template chính sách tập trung của toàn công ty.

```mermaid
flowchart LR
    U["User Prompt"] --> MA1["Model Armor\nsanitizeUserPrompt()\n(Chặn Injection / PII)"]
    MA1 -->|An toàn| LLM["Vertex AI Model\n(Gemini / Claude / Llama)"]
    MA1 -->|Vi phạm| Block["Trả về thông báo từ chối an toàn\n(Không tốn token LLM)"]
    LLM --> MA2["Model Armor\nsanitizeModelResponse()\n(Chặn rò rỉ PII / Malicious URL)"]
    MA2 --> Out["Trả kết quả cho User"]
```

### Lớp 3: Bảo mật Hạ tầng Doanh nghiệp trên Google Cloud
- **Zero Data Training:** Google Cloud cam kết theo điều khoản dịch vụ không sử dụng prompt/response của khách hàng Vertex AI để huấn luyện lại model nền tảng.
- **VPC Service Controls (VPC-SC) & Private Service Connect:** Cách ly hoàn toàn luồng gọi API trong mạng riêng, chống rò rỉ dữ liệu ra internet.
- **CMEK (Customer-Managed Encryption Keys):** Tự quản lý khóa mã hóa trên Cloud KMS cho dữ liệu cache, RAG corpus, tuned model và batch storage.
- **Cloud Audit Logs & Cloud Trace:** Truy vết toàn bộ lệnh gọi API và tích hợp OpenTelemetry để giám sát latency/token theo từng bước.

---

## 4. Tổng kết Giới hạn Kỹ thuật & Anti-Patterns cần tránh khi Code

Đây là danh sách các "bẫy kỹ thuật" thực tế thường gặp khi triển khai Vertex AI API vào dự án:

| Vấn đề / Anti-Pattern | Hậu quả thực tế | Giải pháp kỹ thuật đúng |
| :--- | :--- | :--- |
| **Gọi Express Mode API Key cho tải Production** | Nhanh chóng dính `429`, thiếu nhiều tính năng Enterprise (GCS IAM, Tuning, VPC), tài khoản thử nghiệm có thời hạn (90 ngày) | Chuyển sang Standard GCP Project + ADC/IAM + Billing trước khi go-live |
| **Nhồi file media lớn dạng base64 inline** | Vượt giới hạn payload (~20MB), ngốn RAM backend, tăng thời gian upload | Upload trực tiếp từ client lên **Google Cloud Storage** bằng Signed URL rồi chỉ truyền `gs://...` URI vào Vertex AI |
| **Truyền sai tham số `ThinkingConfig` giữa các đời model** | Lỗi `400 INVALID_ARGUMENT` khi dùng `thinking_level` cho Gemini 2.5 hoặc truyền cả `thinking_budget` lẫn `thinking_level` cho Gemini 3+/4 | Chuẩn hóa config theo từng model family trong một lớp adapter/factory duy nhất |
| **Tự dựng lại lịch sử model turn khi bật Thinking + Tool Call** | Mất `thought_signature`, gây lỗi API hoặc suy giảm nghiêm trọng chất lượng suy luận ở lượt tiếp theo | Luôn append nguyên vẹn `response.candidates[0].content` vào mảng lịch sử |
| **Chạy vòng lặp online `generate_content` cho 10.000+ item** | Dính `429` liên tục, tốn gấp đôi tiền, làm nghẽn traffic người dùng thật | Gom thành file JSONL trên GCS và dùng **Batch Prediction API** |
| **Hard-code Model ID và không theo dõi `usageMetadata`** | Gãy hệ thống khi model phiên bản cũ bị ngừng hỗ trợ (deprecation), không kiểm soát được hóa đơn token (đặc biệt là `thoughts_token_count`) | Đưa `MODEL_ID` vào env/config trung tâm; luôn log `prompt_token_count`, `candidates_token_count`, `thoughts_token_count`, `cached_content_token_count` vào hệ thống monitoring |
| **Tin tưởng tuyệt đối output LLM trước khi ghi DB / chạy lệnh** | Rủi ro hallucination tham số, prompt injection gây xóa/sửa dữ liệu trái phép | Kết hợp **Structured Outputs (`response_schema`)**, kiểm tra phân quyền ở tầng Backend (không tin quyền từ prompt), áp dụng **Model Armor** và yêu cầu xác nhận người dùng với tác vụ phá hủy |
