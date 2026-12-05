"""Unit tests for CamelModel wire format, JWT Auth, and LocalStorageAdapter."""

from __future__ import annotations

from datetime import date
from pathlib import Path
from uuid import uuid4

import pytest

from core.auth import create_access_token, decode_access_token, hash_password, verify_password
from core.config import Settings, normalize_async_database_url
from core.schemas import AppError, CourseSchema
from core.storage import LocalStorageAdapter


def test_neon_supabase_database_url_normalization_and_backup_keys() -> None:
    neon_raw = "postgresql://user:pw@ep-cool.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    normalized = normalize_async_database_url(neon_raw)
    assert normalized.startswith("postgresql+asyncpg://")
    assert "ssl=require" in normalized
    assert "sslmode" not in normalized
    assert "channel_binding" not in normalized

    s = Settings(google_backup_api_keys="vertex:vk_123, gemini:gk_456, raw_789")
    assert s.backup_api_keys_list == [(True, "vk_123"), (False, "gk_456"), (False, "raw_789")]


def test_camel_model_serialization_and_parsing() -> None:
    course_id = uuid4()
    parsed = CourseSchema.model_validate(
        {
            "id": str(course_id),
            "code": "CO2003",
            "title": "Cấu trúc Dữ liệu & Giải thuật",
            "semester": "HK261",
            "examDate": "2026-12-20",
        }
    )
    assert parsed.exam_date == date(2026, 12, 20)
    dumped = parsed.model_dump(by_alias=True)
    assert "examDate" in dumped
    assert "createdAt" in dumped
    assert "exam_date" not in dumped


def test_password_hash_and_jwt_roundtrip() -> None:
    hashed = hash_password("hcmut2026")
    assert verify_password("hcmut2026", hashed) is True
    assert verify_password("wrong", hashed) is False

    uid = uuid4()
    token = create_access_token(uid, "test@hcmut.edu.vn")
    payload = decode_access_token(token)
    assert payload["sub"] == str(uid)
    assert payload["email"] == "test@hcmut.edu.vn"

    with pytest.raises(AppError) as exc_info:
        decode_access_token("not-a-valid-jwt")
    assert exc_info.value.code == "UNAUTHORIZED"


@pytest.mark.asyncio
async def test_local_storage_adapter_roundtrip_and_sha256(tmp_path: Path) -> None:
    adapter = LocalStorageAdapter(tmp_path)
    data = b"%PDF-1.4 Canderes HCMUT Lecture Slides"
    stored = await adapter.save_bytes("courses/co2003/lecture1.pdf", data, "application/pdf")
    assert stored.storage_uri == "local://courses/co2003/lecture1.pdf"
    assert stored.size_bytes == len(data)
    assert len(stored.sha256_hash) == 64

    loaded = await adapter.read_bytes(stored.storage_uri)
    assert loaded == data

    await adapter.delete(stored.storage_uri)
    with pytest.raises(FileNotFoundError):
        await adapter.read_bytes(stored.storage_uri)
