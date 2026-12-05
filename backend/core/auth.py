"""Local JWT HS256 auth + PBKDF2 password hashing + backend-enforced user_id dependency."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt
from fastapi import Header

from core.config import get_settings
from core.schemas import AppError

# Fixed deterministic UUID for seeded HCMUT demo user (matches backend/db/seed.py)
DEMO_USER_ID = UUID("00000000-0000-4000-8000-000000000001")
DEMO_USER_EMAIL = "sinh.vien@hcmut.edu.vn"
DEMO_USER_DISPLAY_NAME = "Nguyễn Minh Anh"


def hash_password(password: str) -> str:
    """Hash password with PBKDF2-HMAC-SHA256 (stdlib, portable across macOS/Linux/Cloud Run)."""
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Constant-time verification for PBKDF2 password hash."""
    try:
        scheme, salt, expected_hex = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
        return hmac.compare_digest(dk.hex(), expected_hex)
    except ValueError:
        return False


def create_access_token(user_id: UUID, email: str) -> str:
    """Issue signed JWT HS256 token."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "email": email,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=settings.jwt_expire_hours)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict[str, str]:
    """Decode and verify JWT HS256 token."""
    settings = get_settings()
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.ExpiredSignatureError as exc:
        raise AppError("UNAUTHORIZED", "Phiên đăng nhập đã hết hạn.", status_code=401) from exc
    except jwt.InvalidTokenError as exc:
        raise AppError("UNAUTHORIZED", "Token xác thực không hợp lệ.", status_code=401) from exc


async def get_current_user_id(authorization: str | None = Header(default=None)) -> UUID:
    """
    FastAPI dependency enforcing backend-controlled `user_id` (Rule 04: never trust LLM user_id).
    Falls back to seeded DEMO_USER_ID when ALLOW_DEMO_FALLBACK=true and no Bearer header is sent.
    """
    settings = get_settings()
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        payload = decode_access_token(token)
        try:
            return UUID(payload["sub"])
        except (KeyError, ValueError) as exc:
            raise AppError("UNAUTHORIZED", "Token không chứa định danh người dùng hợp lệ.", status_code=401) from exc

    if settings.allow_demo_fallback:
        return DEMO_USER_ID

    raise AppError("UNAUTHORIZED", "Thiếu Bearer token xác thực.", status_code=401)
