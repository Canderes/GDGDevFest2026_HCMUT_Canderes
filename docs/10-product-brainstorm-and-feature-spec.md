# 10. Mô tả Sơ lược Tính năng & Đề xuất Đột phá Sản phẩm (Product Brainstorming Spec)

Tài liệu này tổng hợp và hệ thống hóa bản thiết kế brainstorming hiện tại của web ứng dụng **Cá nhân hóa việc học tập cho sinh viên Việt Nam**, đối chiếu với **5 trụ cột đề bài**, đồng thời đề xuất các **tính năng đột phá** tối ưu cho ràng buộc **100% Google AI Models** và **ngân sách \$5 USD Google Cloud Credits**.

---

## 1. Bối cảnh, Trụ cột Đề bài & Ràng buộc Kỹ thuật

### 5 Trụ cột tính năng mục tiêu
1. **AI Chatbot & Virtual Assistant:** Chatbot / trợ lý học tập thông minh có khả năng tương tác và giải đáp thắc mắc.
2. **Multimodal AI:** Xử lý văn bản, hình ảnh, tài liệu (PDF/slide/đề thi/ảnh chụp bài làm) tạo trải nghiệm học đa dạng.
3. **AI-Powered Content Generation:** Tự động tạo câu hỏi, đề ôn tập (mock exam), flashcards và tóm tắt tài liệu.
4. **Personalized Learning:** Đề xuất nội dung và xây dựng lộ trình học tập phù hợp với từng người dùng (theo chuyên ngành, trình độ, lịch học).
5. **AI Agent Development:** Tác nhân AI kết nối và điều phối các công cụ trong hệ thống để tự động hóa tác vụ học tập.

### Ràng buộc cốt lõi
- **Chỉ sử dụng Google AI Models** (Gemini 2.5/3.x Flash-Lite & Flash, Vertex Embeddings, Imagen Fast — thông qua Vertex AI / Google Gen AI SDK).
- **Ngân sách \$5 USD Google Cloud Credits:** Ưu tiên kiến trúc *Zero Fixed Cost* (không dùng dịch vụ chạy node 24/7 như Vertex Vector Search hay GPU Endpoint), phân tầng model (`flash-lite` cho tác vụ nhẹ, `flash` cho suy luận/multimodal) và lưu kết quả sinh sẵn vào DB.
- **Loại bỏ luồng Speech/Audio Real-time (Live API):** Để giảm độ phức tạp WebSocket âm thanh, giữ kiến trúc gọn nhẹ, ổn định cao và tiết kiệm tối đa ngân sách \$5.

---

## 2. Chuyển hóa Sơ đồ Brainstorming Hiện tại

Sơ đồ luồng hệ thống từ bản phác thảo của team được chuẩn hóa thành 4 nhánh đầu vào chính từ người dùng (`user`):

```mermaid
flowchart LR
    User["User (Sinh viên)"]

    %% Nhánh 1: Docs & Knowledge Base
    User -->|docs| Slides["Slides bài giảng"]
    User -->|docs| Curr["Curriculum (Đề cương)"]
    User -->|docs| Exam["Exam (Đề thi mẫu)"]

    Slides --> RAG["RAG / Key Concepts"]
    Curr --> RAG
    Exam --> RAG
    Exam -.-> Mock["Mock Exam / Flashcards"]
    RAG <--> GCS["Google Cloud Storage"]
    RAG --> Search["Semantic Search"]
    RAG --> Graph["GraphView (Đồ thị tri thức)"]

    %% Nhánh 2: Query & Agents
    User -->|question / query| LLM["Google AI (Gemini)"]
    LLM <--> RAG

    %% Nhánh 3: Personalization Config
    User -->|config| Major["Major & Hồ sơ học tập"]
    Major --> Profile["Context & Semantic Profile"]

    %% Gộp luồng trả lời & Agent
    LLM --> Merge(( ))
    Profile --> Merge
    Merge --> Answer["Answer"]
    Answer --> Chat["Chat Interface"]
    Chat --> Agents["AI Agents"]
    Agents --> Tools["Contact with all tools in web\n(Search, Graph, Flashcard, Mock, Calendar...)"]

    %% Nhánh 4: Calendar & Schedule
    User -->|Calendar| Schedule["Schedule"]
    Schedule --> Plan["Set Plan & Progress"]
```

---

## 3. Phần A: Liệt kê Sơ lược các Tính năng Hiện tại (Baseline Features)

### Module 1: Kho học liệu Đa phương thức & RAG (`docs` → `Cloud Storage` → `RAG / key` → `search`)
- **Upload & Phân loại tài liệu:** Sinh viên tải lên 3 nhóm tài liệu cốt lõi của mỗi môn học:
  - `slides`: Slide bài giảng (PDF/PPTX/ảnh chụp bảng).
  - `curr` (Curriculum): Đề cương môn học, chuẩn đầu ra, danh sách chương.
  - `exam`: Đề thi cũ, bài tập lớn, ngân hàng câu hỏi.
- **Lưu trữ & Chỉ mục hóa:** Lưu file gốc trên **Google Cloud Storage (GCS)**; trích xuất văn bản, hình ảnh, công thức và các khái niệm cốt lõi (`key`) để đánh chỉ mục cho hệ thống **RAG**.
- **Tìm kiếm ngữ nghĩa (`search`):** Tra cứu nhanh theo ý nghĩa (không chỉ khớp từ khóa) xuyên suốt slide và đề cương, trả về đúng đoạn trích kèm số trang/tên file nguồn.

### Module 2: Đồ thị Tri thức Trực quan (`graphView`)
- Tự động bóc tách các khái niệm chính (`key`) và mối liên hệ (cha–con, liên quan, tiên quyết) từ `slides` và `curr`.
- Hiển thị dưới dạng **đồ thị tương tác (Knowledge Graph)** giúp sinh viên nhìn toàn cảnh cấu trúc môn học thay vì đọc tuyến tính hàng trăm trang PDF.
- Cho phép bấm vào từng node khái niệm để xem nhanh tóm tắt, tài liệu nguồn liên quan hoặc khởi tạo câu hỏi ôn tập cho riêng chủ đề đó.

### Module 3: Tự động Sinh Nội dung Ôn tập (`exam` → `mock / flashcard`)
- **Mock Exam Generator:** Dựa trên `exam` (đề mẫu) kết hợp kiến thức trong `slides`/`curr`, tự động tạo đề thi thử đúng định dạng (trắc nghiệm, tự luận ngắn), có đồng hồ bấm giờ và chấm điểm + giải thích chi tiết.
- **Flashcard Generator:** Tự động trích xuất định nghĩa, công thức, cặp hỏi–đáp cốt lõi thành thẻ ghi nhớ (hỗ trợ ôn tập lặp lại ngắt quãng — Spaced Repetition).
- **Tóm tắt thông minh:** Tóm tắt nhanh theo từng chương hoặc theo từng khái niệm chính.

### Module 4: Cấu hình Cá nhân hóa theo Chuyên ngành (`config` → `major` → `context / semantic`)
- Sinh viên khai báo chuyên ngành (`major`, VD: Khoa học Máy tính, Kỹ thuật Điện, Quản trị Kinh doanh...), năm học, mục tiêu điểm số và phong cách tiếp thu mong muốn.
- Hệ thống duy trì lớp **`context` & `semantic` profile** để mọi câu trả lời của LLM tự động điều chỉnh độ sâu học thuật, ngôn ngữ chuyên ngành (giữ đúng thuật ngữ tiếng Anh chuyên môn kèm giải thích tiếng Việt) và ví dụ minh họa phù hợp với ngành học.

### Module 5: Trợ lý Chat & AI Agent điều phối toàn Web (`question/query` → `LLM` → `Chat` → `Agents → Contact with all tools in web`)
- **AI Chat gắn ngữ cảnh:** Kết hợp đồng thời câu hỏi người dùng + tri thức từ `RAG` + hồ sơ cá nhân hóa (`context/semantic`) để đưa ra câu trả lời chính xác, bám sát môn học.
- **AI Agents kết nối toàn bộ công cụ trên Web:** Thay vì chỉ trả lời văn bản thụ động, Agent đóng vai trò bộ não điều phối — tự quyết định gọi các công cụ nội bộ của ứng dụng (Function Calling) như:
  - Tìm kiếm tài liệu trong `RAG / search`.
  - Tạo mới bộ `flashcard` hoặc `mock exam` từ nội dung vừa hỏi.
  - Điều hướng/lọc các node trên `graphView`.
  - Thêm hoặc điều chỉnh buổi học trong `Calendar / schedule`.

### Module 6: Lịch học & Quản lý Tiến độ (`Calendar` → `schedule` → `set plan and progress`)
- Sinh viên nhập lịch học, mốc thi giữa kỳ/cuối kỳ, deadline đồ án và quỹ thời gian rảnh trong tuần.
- Hệ thống tự động chia nhỏ mục tiêu học tập thành kế hoạch theo ngày/tuần (`set plan`) và cập nhật tiến độ hoàn thành (`progress`) trực quan.

### Bảng ánh xạ Bản hiện tại với 5 Trụ cột Đề bài

| Trụ cột Đề bài | Module tương ứng trong bản hiện tại | Google AI Model dự kiến (Tối ưu \$5) |
| :--- | :--- | :--- |
| **1. AI Chatbot & Virtual Assistant** | `LLM` + `Chat` + `RAG` | `gemini-2.5-flash` / `gemini-2.5-flash-lite` |
| **2. Multimodal AI** | Upload `slides` (PDF có biểu đồ/hình), `exam` scan | `gemini-2.5-flash` (Native Multimodal) |
| **3. AI-Powered Content Generation** | `mock / flashcard` + Tóm tắt theo `key` | `gemini-2.5-flash-lite` + `response_schema` (JSON) |
| **4. Personalized Learning** | `config` (`major`, `context/semantic`) + `Calendar` (`set plan & progress`) | `gemini-2.5-flash-lite` + Knowledge State trong DB |
| **5. AI Agent Development** | `Agents` → `Contact with all tools in web` | `gemini-2.5-flash` + Function Calling (hoặc Google ADK) |

---

## 4. Phần B: 5 Tính năng Đột phá đã chốt (Locked Breakthrough Features)

Bản brainstorming hiện tại đã phủ đủ 5 trụ cột đề bài. Team đã thống nhất **giữ lại toàn bộ 5 tính năng đột phá dưới đây** (và **loại bỏ** tính năng *2-Minute Oral Defense / Speech Live API* để đảm bảo độ gọn nhẹ và ổn định tối đa cho toàn hệ thống):

### Đột phá 1: "Graph-Driven Mastery Heatmap" (Biến `graphView` thành Bản đồ Nhiệt Lỗ hổng)
- **Vấn đề giải quyết:** Nhiều app có `graphView` nhưng chỉ để "ngắm cho đẹp", không gắn với kết quả học tập thực tế.
- **Cách hoạt động:**
  - Mỗi node trên `graphView` tự động đổi màu theo điểm thành thạo thực tế từ `mock` và `flashcard`: 🔴 **Hổng (< 50%)** | 🟡 **Đang củng cố (50–80%)** | 🟢 **Đã vững (> 80%)**.
  - Khi sinh viên làm sai 1 câu thuộc node nâng cao, hệ thống tự **truy ngược cạnh tiên quyết (prerequisite edge)** trên đồ thị để chỉ ra gốc rễ kiến thức nền đang bị hổng.
  - Có 1 nút **"Lập kế hoạch lấp lỗ hổng"**: Agent gom toàn bộ node 🔴 và tự động xếp lịch ôn ưu tiên vào `Calendar / schedule`.
- **Chi phí trên \$5:** Rất thấp (tính toán heatmap bằng logic DB + `flash-lite`).
- **Tác động:** Kết nối **4 khối rời rạc (`graphView` + `mock/flashcard` + `Agents` + `Calendar`) thành một vòng lặp cá nhân hóa khép kín**.

### Đột phá 2: "Exam DNA Analyzer" (Giải mã "Gen" Đề thi & Bản đồ Trọng tâm)
- **Vấn đề giải quyết:** Nỗi lo lớn nhất của sinh viên VN mùa thi là giáo trình 300 trang nhưng không biết chương nào hay ra thi nhất.
- **Cách hoạt động:**
  - Khi sinh viên upload đề thi các năm trước (`exam`) cùng đề cương (`curr`) và slide (`slides`), AI đối chiếu chéo để sinh **Báo cáo Trọng tâm Đề thi (Exam DNA)**:
    - Tỷ trọng điểm số theo từng chương/node trên `graphView` (VD: *Chương 3 chiếm 35% câu hỏi trong 3 đề gần nhất*).
    - Các dạng bài lặp lại phổ biến + mức độ tư duy (Nhớ / Hiểu / Vận dụng).
  - Tự động gắn nhãn 🔥 **"Trọng tâm thi"** lên các node trên `graphView` và ưu tiên xếp vào `schedule` khi còn dưới 7 ngày tới kỳ thi.
- **Chi phí trên \$5:** Rất thấp (chạy 1 lần khi upload đề mẫu bằng `gemini-2.5-flash` + `response_schema`, lưu kết quả vào DB).

### Đột phá 3: "Socratic Snap & Verify" (Chụp bài viết tay / Nộp Code → Tự kiểm chứng bằng Code Execution)
- **Vấn đề giải quyết:** Sinh viên học Toán, Lý, Hóa, Thuật toán thường viết nháp ra giấy; AI thông thường hay **tính nhầm** hoặc **giải hộ nguyên bài** khiến sinh viên học vẹt.
- **Cách hoạt động:**
  - Sinh viên chụp ảnh bài giải viết tay (hoặc dán đoạn code đang bug) gửi thẳng vào `Chat`.
  - Gemini Multimodal đọc ảnh + bật **Built-in `code_execution`** tự viết script Python kiểm chứng từng phép biến đổi toán học/logic.
  - AI trả về **phản hồi theo phương pháp Socratic**: chỉ đúng dòng/bước đầu tiên bị sai và đặt câu hỏi gợi mở (kèm 3 mức hỗ trợ: *Gợi ý nhẹ → Gợi ý công thức → Lời giải đầy đủ*), sau đó tự cập nhật điểm yếu vào hồ sơ `context/semantic`.
- **Chi phí trên \$5:** Thấp (`gemini-2.5-flash` + `code_execution` không tốn phí hạ tầng sandbox riêng).
- **Tác động:** Khai thác trọn vẹn **Multimodal AI** + giải quyết nỗi lo "AI tính sai / AI làm hộ bài tập" trong giáo dục.

### Đột phá 4: "Agent Action-on-Canvas" (Co-pilot điều khiển trực tiếp Giao diện Web)
- **Vấn đề giải quyết:** Biến mũi tên `Agents -> Contact with all tools in web` trong bản vẽ thành trải nghiệm thực sự ấn tượng thay vì chỉ là tool gọi ngầm.
- **Cách hoạt động:**
  - Sinh viên chỉ cần ra lệnh 1 câu tự nhiên trong Chat, ví dụ: *"Thứ 6 tuần sau mình thi giữa kỳ môn Hệ điều hành, mình hay nhầm phần Deadlock lắm, lên kế hoạch cứu mình với"*.
  - Agent tự thực thi **chuỗi đa công cụ (Multi-step Tool Calling)** có hiển thị trực quan từng bước đang chạy trên UI:
    1. `search_course_rag("Deadlock")` → Trích xuất đúng các trang slide liên quan.
    2. `highlight_graph_nodes(["Deadlock", "Banker Algorithm"])` → Tự động zoom và sáng đèn đúng cụm node trên `graphView`.
    3. `create_flashcards(topic="Deadlock", count=8)` → Tạo sẵn bộ 8 thẻ ghi nhớ.
    4. `propose_schedule_plan(exam_date="next_friday", focus="Deadlock")` → Hiển thị thẻ **Xác nhận 1-click** để thêm ngay 3 buổi ôn tập vào `Calendar`.
- **Chi phí trên \$5:** Thấp (dùng `gemini-2.5-flash` Function Calling).
- **Tác động:** Thể hiện rõ nét nhất năng lực **AI Agent Development** khi demo trực tiếp.

### Đột phá 5: "Dynamic Visual Explainer" (Giải thích bằng Sơ đồ tương tác tức thì)
- **Vấn đề giải quyết:** Các khái niệm trừu tượng (luồng thuật toán, kiến trúc mạng, phản ứng dây chuyền, mô hình kinh tế) rất khó hiểu nếu chỉ đọc chữ.
- **Cách hoạt động:**
  - Khi sinh viên hỏi *"Giải thích trực quan cơ chế..."* trong `Chat`, Agent tự chọn xuất **sơ đồ Mermaid / biểu đồ tương tác render trực tiếp trong khung chat** (\$0 phí phụ trợ), có cơ chế kiểm tra & tự sửa cú pháp Mermaid để không bao giờ vỡ UI.
  - Tùy chọn nâng cao: nút bấm sinh hình minh họa bằng **Imagen Fast** (chỉ gọi khi sinh viên chủ động yêu cầu để kiểm soát chi phí).

> *(Đã loại bỏ đề xuất "2-Minute Oral Defense / Gemini Live API" theo quyết định chốt phạm vi nhằm tránh phức tạp hóa xử lý âm thanh thời gian thực).*

---

## 5. Ma trận Phạm vi đã chốt (Locked Scope Matrix)

| Mức ưu tiên | Tính năng | Trụ cột đề bài ghi điểm | Độ khó kỹ thuật | Chi phí trên \$5 |
| :--- | :--- | :--- | :---: | :---: |
| **P0 (Core MVP)** | Upload `slides`/`curr`/`exam` (GCS) + Hybrid RAG `search` (`pgvector`) | Multimodal, Chatbot | Trung bình | Rất thấp |
| **P0 (Core MVP)** | `graphView` + **Đột phá 1: Mastery Heatmap** | Personalized, Content Gen | Trung bình | Rất thấp |
| **P0 (Core MVP)** | `mock / flashcard` tự động (`response_schema` JSON + FSRS-6) | Content Gen | Thấp | Rất thấp |
| **P0 (Core MVP)** | `config` (`major`, `context/semantic`) + `Calendar / schedule` | Personalized | Thấp | Rất thấp |
| **P0 (Core MVP)** | `Chat` + **Đột phá 4: Agent Action-on-Canvas** (gọi 4–5 tool web thật) | Chatbot, AI Agent | Trung bình | Thấp |
| **P1 (Đột phá chốt)** | **Đột phá 2: Exam DNA Analyzer** (đối chiếu `exam` ↔ `curr`/`slides`) | Content Gen, Personalized | Thấp – TB | Rất thấp |
| **P1 (Đột phá chốt)** | **Đột phá 3: Socratic Snap & Verify** (Ảnh bài viết tay + `code_execution`) | Multimodal, Chatbot | Trung bình | Thấp |
| **P1 (Đột phá chốt)** | **Đột phá 5: Dynamic Visual Explainer** (Mermaid tự kiểm lỗi trong Chat) | Content Gen, Multimodal | Rất thấp | ~\$0 |

---

## 6. Bước tiếp theo: Nghiên cứu Kỹ thuật SOTA & Lên kế hoạch Triển khai

Xem tài liệu chuyên sâu về các kỹ thuật SOTA tối ưu hiệu năng, chất lượng sư phạm và độ ổn định toàn hệ thống tại [11-sota-optimization-and-reliability.md](./11-sota-optimization-and-reliability.md) trước khi chốt tech stack và bắt đầu thiết kế chi tiết DB/API.
