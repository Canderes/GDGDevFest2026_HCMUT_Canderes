# 04. Gemini Live API: Streaming Âm thanh & Video hai chiều thời gian thực

**Gemini Live API** trên Vertex AI mở một phiên kết nối **WebSocket hai chiều (bidirectional streaming)** độ trễ cực thấp (sub-second), cho phép ứng dụng xây dựng trải nghiệm hội thoại giọng nói và thị giác thời gian thực mà **không cần ghép nối rời rạc STT → LLM → TTS**.

---

## 1. Các năng lực kỹ thuật cốt lõi của Live API

| Khả năng | Chi tiết kỹ thuật |
| :--- | :--- |
| **Native Audio-to-Audio** | Model nghe trực tiếp sóng âm (nhận biết giọng điệu, cảm xúc, ngập ngừng, tiếng ồn) và phát trực tiếp âm thanh tự nhiên thay vì chuyển trung gian qua text |
| **Barge-in (Ngắt lời tự nhiên)** | Hỗ trợ Voice Activity Detection (VAD) phía server: khi người dùng nói chen vào giữa lúc AI đang trả lời, server tự động ngắt luồng audio cũ (`interrupted=True`) và chuyển sang nghe ngay lập tức |
| **Multimodal Live Vision** | Có thể đẩy luồng khung hình từ **Camera** hoặc **Chia sẻ màn hình (Screen Share)** (~1 FPS JPEG) song song với micro để AI quan sát và hướng dẫn trực tiếp |
| **Tool / Function Calling trong phiên Live** | Hỗ trợ gọi hàm đồng bộ hoặc bất đồng bộ (Non-blocking) ngay giữa cuộc trò chuyện giọng nói (VD: đặt lịch, tra cứu đơn hàng, bật/tắt thiết bị IoT) |
| **Session Resumption & Context Compression** | Cho phép nối lại phiên khi mạng chập chờn và nén ngữ cảnh để kéo dài phiên hội thoại vượt qua giới hạn thời gian kết nối WebSocket mặc định |

### Quy chuẩn định dạng Audio / Video
- **Audio đầu vào (Client → Vertex AI):** Raw **16-bit PCM**, tần số lấy mẫu **16 kHz** (little-endian, mono) — MIME: `audio/pcm;rate=16000`.
- **Audio đầu ra (Vertex AI → Client):** Raw **16-bit PCM**, tần số **24 kHz** (little-endian, mono).
- **Khung hình Video đầu vào:** Ảnh JPEG/PNG nén (khuyến nghị 768×768 hoặc 1024×1024 ở mức 1 FPS để tối ưu băng thông & token).

---

## 2. Kiến trúc triển khai chuẩn (Production Architecture)

> **Cảnh báo bảo mật:** Không kết nối trực tiếp từ trình duyệt/mobile tới Vertex AI bằng Service Account hay OAuth token dài hạn. Hãy dùng **Backend WebSocket Relay (Proxy)** (hoặc cơ chế ephemeral token nếu áp dụng) để kiểm soát danh tính người dùng, giới hạn thời lượng phiên và bảo mật GCP credentials.

```mermaid
sequenceDiagram
    participant Client as Browser / Mobile App (Mic + Cam)
    participant BFF as Backend WebSocket Proxy (FastAPI / Node.js)
    participant Vertex as Vertex AI Live API (WebSocket)

    Client->>BFF: Kết nối WSS + JWT Auth người dùng
    BFF->>Vertex: client.aio.live.connect(model, LiveConnectConfig)
    loop Streaming Hai Chiều Thời Gian Thực
        Client->>BFF: Binary PCM 16kHz chunks + JPEG frames (1fps)
        BFF->>Vertex: session.send_realtime_input(...)
        Vertex-->>BFF: Audio PCM 24kHz chunks / Text / ToolCall / Interrupted signal
        BFF-->>Client: Đẩy audio chunk về AudioWorklet phát ngay lập tức
    end
```

---

## 3. Code mẫu: Python (`google-genai` + `asyncio`)

```python
import asyncio
from google import genai
from google.genai import types

# Khởi tạo client cho Vertex AI
# Lưu ý: Kiểm tra region hỗ trợ Live API (VD: us-central1) và model live hiện hành
client = genai.Client(
    vertexai=True,
    project="your-gcp-project-id",
    location="us-central1",
)

# Model hỗ trợ Live API (VD: gemini-3.8-live hoặc gemini-2.5-flash-live / native-audio tùy region)
LIVE_MODEL_ID = "gemini-3.8-live"

async def run_live_session():
    config = types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],  # Hoặc [types.Modality.TEXT]
        system_instruction=types.Content(
            parts=[types.Part.from_text(text="Bạn là trợ lý phỏng vấn kỹ thuật, trả lời ngắn gọn và tự nhiên.")]
        ),
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Aoede")
            )
        ),
    )

    async with client.aio.live.connect(model=LIVE_MODEL_ID, config=config) as session:
        print("Đã mở kết nối WebSocket Live API.")

        # 1. Gửi lượt text hoặc đẩy audio chunk thời gian thực
        await session.send_client_content(
            turns=types.Content(
                role="user",
                parts=[types.Part.from_text(text="Chào bạn, hãy đặt câu hỏi phỏng vấn đầu tiên về hệ thống phân tán.")],
            ),
            turn_complete=True,
        )

        # Ví dụ gửi chunk âm thanh micro 16kHz PCM liên tục:
        # await session.send_realtime_input(
        #     audio=types.Blob(data=pcm_16khz_bytes, mime_type="audio/pcm;rate=16000")
        # )
        #
        # Ví dụ gửi khung hình màn hình / camera:
        # await session.send_realtime_input(
        #     video=types.Blob(data=jpeg_frame_bytes, mime_type="image/jpeg")
        # )

        # 2. Vòng lặp nhận dữ liệu phản hồi
        async for response in session.receive():
            server_content = response.server_content
            if not server_content:
                continue

            # Kiểm tra tín hiệu bị người dùng ngắt lời (barge-in)
            if server_content.interrupted:
                print("\n[Barge-in] Người dùng ngắt lời -> Dừng buffer phát âm thanh hiện tại.")
                continue

            if server_content.model_turn:
                for part in server_content.model_turn.parts:
                    if part.text:
                        print(part.text, end="", flush=True)
                    if part.inline_data:
                        pcm_24khz_audio = part.inline_data.data
                        # Đẩy pcm_24khz_audio ra loa hoặc gửi qua WebSocket về Frontend
                        print(f"[Nhận audio chunk: {len(pcm_24khz_audio)} bytes]")

            if server_content.turn_complete:
                print("\n[Hoàn tất lượt trả lời]")
                break

if __name__ == "__main__":
    asyncio.run(run_live_session())
```

---

## 4. Code mẫu: TypeScript / Node.js (`@google/genai`)

```typescript
import { GoogleGenAI, Modality } from '@google/genai';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GOOGLE_CLOUD_PROJECT!,
  location: 'us-central1',
});

async function startLiveProxy() {
  const session = await ai.live.connect({
    model: 'gemini-3.8-live',
    config: {
      responseModalities: [Modality.AUDIO],
      systemInstruction: 'Bạn là trợ lý hỗ trợ kỹ thuật trực tuyến, phản hồi súc tích.',
    },
    callbacks: {
      onopen: () => {
        console.log('Kết nối Live API thành công.');
      },
      onmessage: (message) => {
        // 1. Xử lý ngắt lời (barge-in)
        if (message.serverContent?.interrupted) {
          console.log('Clear client audio playback queue!');
          return;
        }

        // 2. Xử lý dữ liệu âm thanh / văn bản trả về
        const parts = message.serverContent?.modelTurn?.parts ?? [];
        for (const part of parts) {
          if (part.text) {
            console.log('Transcript:', part.text);
          }
          if (part.inlineData?.data) {
            const pcmBase64 = part.inlineData.data;
            // Forward buffer PCM 24kHz này xuống Frontend WebSocket
            console.log(`Received audio chunk (${pcmBase64.length} base64 chars)`);
          }
        }

        // 3. Xử lý Tool Call trong lúc đang nói chuyện (nếu có khai báo tools)
        if (message.toolCall) {
          console.log('Model yêu cầu gọi tool:', message.toolCall.functionCalls);
        }
      },
      onerror: (err) => console.error('Live API error:', err),
      onclose: (ev) => console.log('Live API closed:', ev.reason),
    },
  });

  // Gửi text hoặc realtime audio/video chunk
  session.sendClientContent({
    turns: [{ role: 'user', parts: [{ text: 'Xin chào, kiểm tra kết nối âm thanh!' }] }],
    turnComplete: true,
  });

  // Khi có chunk PCM 16kHz từ micro client:
  // session.sendRealtimeInput({
  //   audio: { data: base64Pcm16k, mimeType: 'audio/pcm;rate=16000' },
  // });
}

startLiveProxy().catch(console.error);
```

---

## 5. Các điểm cần lưu ý khi đưa Live API vào thực tế

1. **Xử lý âm thanh trên trình duyệt:** Dùng `AudioWorkletNode` (Web Audio API) thay vì `ScriptProcessorNode` (đã cũ) để lấy mẫu micro về đúng 16kHz PCM và tạo ring-buffer phát mượt âm thanh 24kHz PCM, kèm lệnh xóa hàng đợi phát ngay khi nhận sự kiện `interrupted`.
2. **Echo Cancellation (Khử tiếng vọng):** Bắt buộc bật `echoCancellation: true, noiseSuppression: true` trong `navigator.mediaDevices.getUserMedia({ audio: ... })` nếu không tiếng loa của AI sẽ dội lại vào micro và tự kích hoạt barge-in liên tục!
3. **Chi phí theo luồng liên tục:** Gửi video 1 FPS liên tục sẽ tiêu thụ token hình ảnh đều đặn mỗi giây. Chỉ bật stream video khi người dùng kích hoạt tính năng chia sẻ camera/màn hình.
4. **Giới hạn thời lượng & Tái kết nối:** Mỗi phiên WebSocket có giới hạn thời lượng kết nối nhất định (thường 10–15 phút cho phiên audio+video nếu không bật nén ngữ cảnh). Thiết kế cơ chế **Session Resumption** lưu `sessionResumptionUpdate.newHandle` để tự động nối lại mượt mà khi socket đóng.
