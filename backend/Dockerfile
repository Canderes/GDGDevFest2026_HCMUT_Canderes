# Lightweight Python 3.11 container ready for Google Cloud Run & Docker Compose
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

WORKDIR /app

# Minimal OS deps for asyncpg / PDF / image extensions M1 & M2 may add later
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN mkdir -p /app/storage/uploads

EXPOSE 8000

# Cloud Run injects $PORT; keep single-worker default for low-RAM free tier (1Gi) & clean SSE
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers"]
