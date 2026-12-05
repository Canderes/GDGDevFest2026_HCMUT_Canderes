"""Bounded PDF intake validation and cheap filename-based classification."""

from __future__ import annotations

import hashlib
import re
import unicodedata
from pathlib import PurePosixPath

import pymupdf
from core.contracts import MAX_PDF_PAGES, MAX_UPLOAD_FILE_BYTES, BatchRejectCode
from fastapi import UploadFile

from .schemas import DocType

READ_CHUNK_BYTES = 256 * 1024
MAX_CLASSIFIER_TEXT = 4000


class UploadRejected(Exception):
    def __init__(self, code: BatchRejectCode, reason: str) -> None:
        super().__init__(reason)
        self.code: BatchRejectCode = code
        self.reason = reason


def display_filename(upload: UploadFile) -> str:
    return PurePosixPath((upload.filename or "").replace("\\", "/")).name or "document.pdf"


async def read_and_hash(upload: UploadFile) -> tuple[bytes, str]:
    # Multipart parsing may already have spooled the upload; don't open oversize PDFs.
    if upload.size is not None and upload.size > MAX_UPLOAD_FILE_BYTES:
        raise UploadRejected("FILE_TOO_LARGE", "Tệp vượt giới hạn 15 MiB.")
    digest = hashlib.sha256()
    data = bytearray()
    while block := await upload.read(READ_CHUNK_BYTES):
        if len(data) + len(block) > MAX_UPLOAD_FILE_BYTES:
            raise UploadRejected("FILE_TOO_LARGE", "Tệp vượt giới hạn 15 MiB.")
        digest.update(block)
        data.extend(block)
    return bytes(data), digest.hexdigest()


def classify_filename(filename: str) -> DocType | None:
    stem = PurePosixPath(filename).stem.casefold().replace("đ", "d")
    plain = "".join(char for char in unicodedata.normalize("NFKD", stem) if not unicodedata.combining(char))
    words = re.findall(r"[a-z]+", plain)
    compact = "".join(words)
    if any(token in compact for token in ("dethi", "giuaky", "cuoiky", "midterm", "final")) or {"exam", "gk", "ck"}.intersection(words):
        return "exam"
    if any(token in compact for token in ("decuong", "syllabus", "outline")) or "curr" in words:
        return "curr"
    if not words or all(word in {"doc", "document", "file", "scan", "pdf", "untitled", "tailieu"} for word in words) or compact == "tailieu":
        return None
    return "slides"


def inspect_pdf(data: bytes, *, first_page_text: bool) -> tuple[int, str]:
    try:
        with pymupdf.open(stream=data, filetype="pdf") as pdf:
            if not pdf.is_pdf or pdf.needs_pass or pdf.page_count < 1:
                raise UploadRejected("INVALID_PDF", "Tệp không phải PDF có thể đọc hoặc đang khóa mật khẩu.")
            pages = pdf.page_count
            if pages > MAX_PDF_PAGES:
                raise UploadRejected("TOO_MANY_PAGES", f"PDF có {pages} trang, vượt giới hạn {MAX_PDF_PAGES} trang.")
            text = ""
            if first_page_text:
                text_page = pdf[0].get_textpage(flags=pymupdf.TEXTFLAGS_TEXT)
                text = text_page.extractText()[:MAX_CLASSIFIER_TEXT]
            return pages, text
    except (ValueError, RuntimeError) as exc:
        raise UploadRejected("INVALID_PDF", "Không đọc được PDF.") from exc
