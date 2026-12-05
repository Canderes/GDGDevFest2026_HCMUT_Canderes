# Hướng dẫn Deploy Cơ bản — Cloudflare Pages + Google Cloud Shell (Cloud Run)

> **Nguyên tắc \$0 Phí cố định (Bảo vệ \$5 USD DevFest Credits / thành viên):**
> - **Frontend (`frontend/`):** Deploy tĩnh trên **Cloudflare Pages** (Free, HTTPS tự động, không giới hạn băng thông).
> - **Backend (`backend/`):** Deploy trên **Google Cloud Run** từ **Google Cloud Shell** (scale-to-zero = \$0 khi không dùng, xác thực Vertex AI trực tiếp qua IAM).
> - **PostgreSQL 16 + `pgvector` + `unaccent`:** Dùng **Neon** hoặc **Supabase Free Tier** (24/7 \$0/tháng). **TUYỆT ĐỐI KHÔNG bật Cloud SQL hoặc Vertex Vector Search.**
> - **Lưu ý về Google Cloud Shell:** Cloud Shell tự tắt sau 20 phút idle → chỉ dùng để chạy lệnh `gcloud` & deploy, KHÔNG dùng làm server chạy web/DB demo.

---

## Phần 1 — Thiết lập GCP 1 lần trên Google Cloud Shell (Lead M0)

Mở [Google Cloud Console](https://console.cloud.google.com/) → bấm biểu tượng **Activate Cloud Shell (`>_`)** ở góc trên phải và chạy tuần tự:

```bash
# 1. Chọn đúng GCP Project đã gắn DevFest Credits
export PROJECT_ID="<DIEN_GCP_PROJECT_ID_CUA_BAN>"
export REGION="us-central1"
gcloud config set project "$PROJECT_ID"

# 2. Kiểm tra Billing đã gắn thành công chưa
gcloud billing projects describe "$PROJECT_ID"

# 3. Bật các API tối thiểu (KHÔNG bật sqladmin hay vector search)
gcloud services enable \
  aiplatform.googleapis.com \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com

# 4. Tạo Service Account quyền tối thiểu cho Cloud Run gọi Vertex AI
gcloud iam service-accounts create canderes-backend-sa \
  --display-name="Canderes StudyOS Backend SA"

gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:canderes-backend-sa@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/aiplatform.user"
```

> **BẮT BUỘC:** Vào **Billing → Budgets & alerts** trên GCP Console, tạo Budget Alert với hạn mức **\$5.00** và mốc cảnh báo **20% (\$1.00) / 50% (\$2.50) / 80% (\$4.00)**.

---

## Phần 2 — Tạo Database PostgreSQL 16 + `pgvector` Free (Neon hoặc Supabase)

1. Tạo 1 project Free trên [Neon](https://neon.tech) (chọn vùng Singapore hoặc US-East) hoặc [Supabase](https://supabase.com).
2. Lấy chuỗi kết nối PostgreSQL, đổi prefix sang asyncpg cho Backend:
   ```text
   postgresql+asyncpg://<USER>:<PASSWORD>@<HOST>/<DBNAME>?ssl=require
   ```
3. Mở SQL Editor của Neon/Supabase (hoặc chạy Alembic từ Cloud Shell) đảm bảo 3 extension đã bật:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   CREATE EXTENSION IF NOT EXISTS unaccent;
   CREATE EXTENSION IF NOT EXISTS pgcrypto;
   ```

---

## Phần 3 — Deploy Backend (FastAPI) lên Cloud Run từ Google Cloud Shell

Chạy trực tiếp trong **Google Cloud Shell**:

```bash
# 1. Clone repo (hoặc git pull nếu đã clone trước đó)
git clone https://github.com/Canderes/GDGDevFest2026_HCMUT_Canderes.git
cd GDGDevFest2026_HCMUT_Canderes

# 2. Chạy Alembic migration & seed dữ liệu mẫu HCMUT lên Neon/Supabase (làm 1 lần hoặc khi đổi schema)
python3 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
export DATABASE_URL="postgresql+asyncpg://<USER>:<PASSWORD>@<HOST>/<DBNAME>?ssl=require"
cd backend && alembic upgrade head && python3 -m db.seed && cd ..

# 3. Deploy Backend lên Google Cloud Run (tự build từ backend/Dockerfile)
# Khuyến nghị đợt đầu chạy MOCK_AI=true để verify thông luồng tốn $0,
# sau khi OK đổi sang MOCK_AI=false cho Demo!
gcloud run deploy canderes-api \
  --source ./backend \
  --region "$REGION" \
  --allow-unauthenticated \
  --service-account "canderes-backend-sa@${PROJECT_ID}.iam.gserviceaccount.com" \
  --timeout 300 \
  --memory 1Gi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 2 \
  --set-env-vars "GOOGLE_GENAI_USE_VERTEXAI=true,GOOGLE_CLOUD_PROJECT=${PROJECT_ID},GOOGLE_CLOUD_LOCATION=${REGION},MOCK_AI=true,BUDGET_SOFT_CAP_USD=3.50,BUDGET_HARD_CAP_USD=4.50,ALLOW_DEMO_FALLBACK=true,ALLOWED_ORIGINS=http://localhost:3000,https://canderes.pages.dev" \
  --set-env-vars "DATABASE_URL=${DATABASE_URL},JWT_SECRET=<CHUOI_BI_MAT_NG_NHIEN_32_KY_TU>,GOOGLE_BACKUP_API_KEYS=<KEY_DU_PHONG_1>,<KEY_DU_PHONG_2>"
```
> *(Ghi chú: `DATABASE_URL` copy thẳng từ Neon/Supabase kể cả `?sslmode=require&channel_binding=require` sẽ được Backend tự chuẩn hóa cho `asyncpg`. `GOOGLE_BACKUP_API_KEYS` hỗ trợ prefix `vertex:<key>` hoặc `gemini:<key>`, tự xoay vòng khi project/key chính bị `429`/`403`.)*

Sau khi deploy xong, kiểm tra ngay:
```bash
curl https://<CLOUD_RUN_URL>/api/v1/health
```
Kết quả trả về `200 OK` kèm `"pgvector": true` và `"budgetRemainingUsd": 5.0` là **Backend đã lên sóng thành công**.

---

## Phần 4 — Deploy Frontend (Next.js Static Export) lên Cloudflare Pages

Thành viên quản lý **Cloudflare** thực hiện trên Dashboard **Cloudflare → Workers & Pages → Create → Pages → Connect to Git**:

1. Chọn Repository: `GDGDevFest2026_HCMUT_Canderes` (nhánh Production: `main`).
2. Điền cấu hình Build:
   - **Framework preset:** `Next.js (Static HTML Export)` (hoặc `None`)
   - **Root directory:** `frontend`
   - **Build command:** `npm run build`
   - **Build output directory:** `out`
3. Thêm **Environment Variables**:
   - *Giai đoạn 1 (Deploy ngay lập tức để kiểm thử UI):*
     - `NEXT_PUBLIC_USE_MOCK` = `true`
     - `NEXT_PUBLIC_API_BASE_URL` = `http://localhost:8000`
   - *Giai đoạn 2 (Khi nối Backend Cloud Run thật):*
     - `NEXT_PUBLIC_USE_MOCK` = `false`
     - `NEXT_PUBLIC_API_BASE_URL` = `https://<CLOUD_RUN_URL>`
     - *(Đồng thời cập nhật `ALLOWED_ORIGINS` trên Cloud Run chứa đúng domain `https://<ten-project>.pages.dev` của Cloudflare Pages!)*
4. Bấm **Save and Deploy** → Mỗi lần M0 merge PR vào `main`, Cloudflare Pages tự động build & cập nhật link web công khai.

---

## Phần 5 — (Tùy chọn Dự phòng) Cloudflare Tunnel cho Localhost Demo

Nếu muốn demo trực tiếp Backend chạy trên máy Lead (dùng Docker Postgres cục bộ, không cần Neon/Cloud Run):

```bash
# Trên máy Lead sau khi chạy docker compose up -d & uvicorn backend.main:app --port 8000
cloudflared tunnel --url http://localhost:8000
```
Copy URL `https://*.trycloudflare.com` dán vào `NEXT_PUBLIC_API_BASE_URL` trên Cloudflare Pages và thêm domain Pages vào `ALLOWED_ORIGINS` trong `.env`.
