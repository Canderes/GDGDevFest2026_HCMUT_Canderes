# 05. Sinh Media Đa phương tiện: Imagen, Veo & Lyria

Bên cạnh xử lý văn bản và hiểu đa phương thức, Vertex AI cung cấp bộ mô hình tạo sinh nội dung đa phương tiện (Generative Media) chuyên dụng cho **Hình ảnh (Imagen + Gemini Native Image)**, **Video kèm âm thanh (Veo)** và **Âm nhạc (Lyria)**.

---

## 1. Tạo & Chỉnh sửa Hình ảnh: Imagen vs. Gemini Native Image

Trên Vertex AI có **hai cách tạo ảnh bằng code**, tùy mục tiêu kỹ thuật mà chọn:

| Tiêu chí | Imagen (`imagen-4.0`, `imagen-3.0-generate-002`) | Gemini Native Image Generation (`response_modalities=["TEXT", "IMAGE"]`) |
| :--- | :--- | :--- |
| **Điểm mạnh nhất** | Độ chân thực ảnh chụp cao nhất, render chữ/typography sắc nét, kiểm soát tỉ lệ khung hình chuẩn, inpainting/outpainting/customization chuyên nghiệp | Chỉnh sửa ảnh **qua hội thoại nhiều lượt** (conversational editing), kết hợp suy luận kiến thức thế giới + sinh kèm văn bản giải thích |
| **API gọi trong `google-genai`** | `client.models.generate_images(...)` / `edit_image(...)` | `client.models.generate_content(..., response_modalities=["TEXT", "IMAGE"])` |
| **Watermark** | Tự động nhúng thủy vân số vô hình **SynthID** | Tự động nhúng **SynthID** |

### Code mẫu: Tạo ảnh bằng Imagen (Python & TypeScript)

#### Python (`google-genai`)
```python
from pathlib import Path
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

result = client.models.generate_images(
    model="imagen-3.0-generate-002",  # Hoặc imagen-4.0 tùy region hỗ trợ
    prompt="Ảnh chụp studio tối giản một chiếc cốc gốm thủ công đặt trên bàn gỗ sồi, ánh sáng nắng sớm, độ sâu trường ảnh mỏng, 8k",
    config=types.GenerateImagesConfig(
        number_of_images=2,
        aspect_ratio="16:9",          # 1:1, 3:4, 4:3, 9:16, 16:9
        output_mime_type="image/png",
        person_generation="ALLOW_ADULT",
        safety_filter_level="BLOCK_MEDIUM_AND_ABOVE",
        add_watermark=True,           # SynthID watermark
    ),
)

for idx, generated_image in enumerate(result.generated_images):
    output_path = Path(f"output_{idx}.png")
    output_path.write_bytes(generated_image.image.image_bytes)
    print(f"Đã lưu: {output_path}")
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

async function generateBanner() {
  const response = await ai.models.generateImages({
    model: 'imagen-3.0-generate-002',
    prompt: 'Minimalist tech conference banner with clean geometric blue and white waves, modern typography space',
    config: {
      numberOfImages: 1,
      aspectRatio: '16:9',
      outputMimeType: 'image/png',
    },
  });

  const imgBytesBase64 = response.generatedImages?.[0]?.image?.imageBytes;
  if (imgBytesBase64) {
    fs.writeFileSync('banner.png', Buffer.from(imgBytesBase64, 'base64'));
    console.log('Đã xuất file banner.png');
  }
}

generateBanner().catch(console.error);
```

### Khả năng chỉnh sửa nâng cao trên Imagen (`imagen-3.0-capability`)
Vertex AI hỗ trợ các tác vụ chỉnh sửa chuyên sâu cho ứng dụng thiết kế/e-commerce:
- **Inpainting (Insert / Remove):** Đưa ảnh gốc + mask vùng chọn để thêm hoặc xóa vật thể.
- **Outpainting:** Mở rộng khung hình ra ngoài rìa ảnh gốc.
- **Product Recontextualization:** Giữ nguyên sản phẩm thật của khách hàng và đặt vào bối cảnh/phông nền mới.
- **Subject / Style Customization:** Truyền 1–4 ảnh tham chiếu (`ReferenceImage`) để giữ nhất quán nhân vật hoặc phong cách thương hiệu.

---

## 2. Tạo Video kèm Âm thanh đồng bộ: Veo (`veo-3.1` / `veo-3.0` / `veo-2.0`)

**Veo** trên Vertex AI hỗ trợ:
- **Text-to-Video:** Sinh video độ phân giải cao (720p/1080p) từ mô tả kịch bản, góc máy, ánh sáng.
- **Image-to-Video:** Đưa ảnh khung hình đầu (và khung hình cuối) để tạo chuyển động mượt mà.
- **Native Audio & Speech (từ Veo 3 / Veo 3.1):** Tự động tạo tiếng động môi trường, nhạc nền và lời thoại khớp khẩu hình ngay trong video đầu ra.

> **Đặc điểm kiến trúc bắt buộc:** Sinh video tốn thời gian (thường 30 giây – vài phút), nên API hoạt động theo mô hình **Long-Running Operation (LRO)** — gọi API nhận ngay `operation.name`, sau đó poll trạng thái bất đồng bộ qua background worker (Cloud Tasks / Celery / BullMQ), **không bao giờ block HTTP request trực tiếp của người dùng**.

### Python (`google-genai` — Text-to-Video xuất thẳng ra Cloud Storage)

```python
import time
from google import genai
from google.genai import types

client = genai.Client(vertexai=True, project="your-project-id", location="us-central1")

# 1. Khởi tạo tác vụ bất đồng bộ (LRO)
operation = client.models.generate_videos(
    model="veo-3.1-generate-001",
    prompt="Cảnh flycam mượt mà bay qua khuôn viên đại học công nghệ hiện đại lúc hoàng hôn, ánh sáng điện ảnh, tiếng gió nhẹ và âm thanh khuôn viên sinh viên.",
    config=types.GenerateVideosConfig(
        aspect_ratio="16:9",
        duration_seconds=8,
        output_gcs_uri="gs://my-media-bucket/veo-outputs/",
        enhance_prompt=True,
    ),
)

print("Đã khởi tạo LRO:", operation.name)

# 2. Poll trạng thái (trong production nên chạy trong worker / cron job)
while not operation.done:
    time.sleep(15)
    operation = client.operations.get(operation)
    print("Đang render video...")

if operation.response:
    for video in operation.response.generated_videos:
        print("Video hoàn tất tại GCS URI:", video.video.uri)
```

### TypeScript (`@google/genai`)

```typescript
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GOOGLE_CLOUD_PROJECT!,
  location: 'us-central1',
});

async function createPromoVideo() {
  let operation = await ai.models.generateVideos({
    model: 'veo-3.1-generate-001',
    prompt: 'Close-up cinematic shot of a sleek espresso machine pouring golden crema into a glass cup, warm morning light.',
    config: {
      aspectRatio: '16:9',
      outputGcsUri: 'gs://my-media-bucket/veo-outputs/',
    },
  });

  while (!operation.done) {
    await new Promise((resolve) => setTimeout(resolve, 15_000));
    operation = await ai.operations.getVideosOperation({ operation });
    console.log('Polling video job...');
  }

  const videoUri = operation.response?.generatedVideos?.[0]?.video?.uri;
  console.log('Generated video GCS URI:', videoUri);
}

createPromoVideo().catch(console.error);
```

---

## 3. Tạo Âm nhạc & Nhạc nền: Lyria (`lyria-2` / `lyria-3-pro`)

**Lyria** trên Vertex AI chuyên sinh nhạc nền chất lượng phòng thu (~30 giây/clip hoặc cấu hình theo phiên bản) từ mô tả thể loại, cảm xúc, nhạc cụ, nhịp độ (BPM), hỗ trợ `negative_prompt` để loại trừ nhạc cụ không mong muốn và `seed` để tái tạo kết quả.

### Gọi Lyria qua Vertex AI Prediction REST Endpoint (Python)

*(Hiện tại các model Media chuyên biệt như `lyria-002` thường được gọi qua endpoint `:predict` của Vertex AI sử dụng OAuth token từ ADC)*:

```python
import base64
from pathlib import Path
import google.auth
import google.auth.transport.requests
import requests

def generate_music_lyria(project_id: str, location: str = "us-central1"):
    creds, _ = google.auth.default()
    creds.refresh(google.auth.transport.requests.Request())

    url = (
        f"https://{location}-aiplatform.googleapis.com/v1/projects/{project_id}"
        f"/locations/{location}/publishers/google/models/lyria-002:predict"
    )
    payload = {
        "instances": [
            {
                "prompt": "Upbeat lo-fi synthwave instrumental track for a coding hackathon montage, 110 BPM, warm analog pads and crisp drums",
                "negative_prompt": "vocals, singing, heavy distortion",
                "seed": 42,
            }
        ],
        "parameters": {"sample_count": 1},
    }

    resp = requests.post(
        url,
        headers={
            "Authorization": f"Bearer {creds.token}",
            "Content-Type": "application/json",
        },
        json=payload,
        timeout=120,
    )
    resp.raise_for_status()
    predictions = resp.json()["predictions"]

    audio_bytes = base64.b64decode(predictions[0]["bytesBase64Encoded"])
    Path("hackathon_theme.wav").write_bytes(audio_bytes)
    print("Đã xuất file nhạc hackathon_theme.wav")
```

---

## 4. Lưu ý Kiến trúc khi Tích hợp Media Generation vào Sản phẩm

1. **Hàng đợi bất đồng bộ (Async Queue Pattern):**
   - `POST /api/media/jobs` → Backend đẩy job vào Pub/Sub hoặc Cloud Tasks → trả `202 Accepted` kèm `job_id`.
   - Worker gọi Imagen/Veo/Lyria → lưu kết quả vào GCS → cập nhật trạng thái vào DB → báo client qua WebSocket/Webhook/Polling kèm **Signed URL** của GCS để tải trực tiếp từ CDN.
2. **Quản lý chi phí chặt chẽ:** Sinh video (Veo) và ảnh độ phân giải cao (Imagen) có đơn giá theo từng ảnh / từng giây video cao hơn nhiều so với sinh text. Luôn đặt **quota theo user** và bước **prompt enhancement/validation** bằng `gemini-2.5-flash` trước khi đẩy sang Veo/Imagen để tránh tốn tiền cho các prompt rác hoặc vi phạm chính sách.
3. **Bản quyền & An toàn:** Vertex AI áp dụng bộ lọc an toàn chống tạo nội dung vi phạm bản quyền/nhân vật nhạy cảm và có chính sách bồi thường sở hữu trí tuệ (IP Indemnity) cho khách hàng doanh nghiệp khi dùng đúng điều khoản.
