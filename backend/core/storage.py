"""Pluggable file storage adapter (Local FS default + extensible hook for Cloudflare R2 / GCS)."""

from __future__ import annotations

import hashlib
from pathlib import Path

from core.config import get_settings
from core.contracts import StorageAdapterProtocol, StoredObject


class LocalStorageAdapter:
    """Zero-cost local filesystem storage adapter with SHA-256 hashing."""

    def __init__(self, base_dir: str | Path) -> None:
        self.base_dir = Path(base_dir).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    async def save_bytes(
        self,
        relative_key: str,
        data: bytes,
        content_type: str = "application/octet-stream",
    ) -> StoredObject:
        safe_key = relative_key.lstrip("/").replace("..", "_")
        target = (self.base_dir / safe_key).resolve()
        if not str(target).startswith(str(self.base_dir)):
            raise ValueError("Invalid storage key outside base directory.")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        digest = hashlib.sha256(data).hexdigest()
        return StoredObject(
            storage_uri=f"local://{safe_key}",
            sha256_hash=digest,
            size_bytes=len(data),
        )

    async def read_bytes(self, storage_uri: str) -> bytes:
        rel = storage_uri.removeprefix("local://").lstrip("/").replace("..", "_")
        target = (self.base_dir / rel).resolve()
        if not str(target).startswith(str(self.base_dir)) or not target.exists():
            raise FileNotFoundError(f"Stored object not found: {storage_uri}")
        return target.read_bytes()

    async def delete(self, storage_uri: str) -> None:
        rel = storage_uri.removeprefix("local://").lstrip("/").replace("..", "_")
        target = (self.base_dir / rel).resolve()
        if str(target).startswith(str(self.base_dir)) and target.exists():
            target.unlink()


def get_storage_adapter() -> StorageAdapterProtocol:
    """
    Factory returning configured storage adapter.
    M1 may extend/register R2 or GCS adapters via STORAGE_BACKEND=r2|gcs when deploying.
    """
    settings = get_settings()
    return LocalStorageAdapter(settings.local_storage_dir)
