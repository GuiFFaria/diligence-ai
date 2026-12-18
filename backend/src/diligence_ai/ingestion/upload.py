"""Validation and storage of untrusted uploads. No database access here."""

import hashlib
import re
import uuid
from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import BinaryIO

from diligence_ai.config import settings

ALLOWED = {".pdf": "pdf", ".htm": "htm", ".html": "html"}
CHUNK = 1024 * 1024
SNIFF_BYTES = 4096
_UNSAFE = re.compile(r"[^\w .-]+")
_HTML_START = re.compile(r"<(!doctype\s+html|html|head|body)\b", re.IGNORECASE)


class UploadError(Exception):
    def __init__(self, status: int, detail: str) -> None:
        super().__init__(detail)
        self.status = status
        self.detail = detail


@dataclass(frozen=True)
class StoredUpload:
    tmp_path: Path  # validated bytes, not yet at their final name
    final_path: Path  # <sha256><ext> inside the upload dir
    name: str  # sanitized display name (no extension)
    kind: str
    size: int


def upload_dir() -> Path:
    path = Path(settings.upload_dir).resolve()
    path.mkdir(parents=True, exist_ok=True)
    return path


def max_mb() -> int:
    return settings.max_upload_mb


def max_bytes() -> int:
    return max_mb() * 1024 * 1024


def split_filename(filename: str | None) -> tuple[str, str]:
    """Return (safe display name, lowercase extension) from a client-supplied filename.

    Only the last path component is kept (both separators), and anything outside word
    characters, spaces, dots and dashes is replaced. The result is never used as a path.
    """
    base = (filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    path = PurePosixPath(base)
    name = _UNSAFE.sub("_", path.stem).strip(" ._-")[:100] or "document"
    return name, path.suffix.lower()


def looks_like_pdf(head: bytes) -> bool:
    return head.startswith(b"%PDF-")


def looks_like_html(head: bytes) -> bool:
    if b"\x00" in head:
        return False
    return bool(_HTML_START.search(head.decode("utf-8", errors="ignore")))


def save_upload(filename: str | None, stream: BinaryIO) -> StoredUpload:
    """Validate type, size and content, then write to a temp file in the upload dir.

    The final name is the content hash, so a client can neither choose a path nor
    overwrite another document, and identical content maps to the same name.
    """
    name, ext = split_filename(filename)
    kind = ALLOWED.get(ext)
    if kind is None:
        raise UploadError(415, "Only PDF and HTML (.pdf, .htm, .html) files are accepted")

    directory = upload_dir()
    tmp = directory / f".upload-{uuid.uuid4().hex}.tmp"
    digest = hashlib.sha256()
    size = 0
    try:
        with tmp.open("wb") as out:
            head = b""
            while block := stream.read(CHUNK):
                if not head:
                    head = block[:SNIFF_BYTES]
                size += len(block)
                if size > max_bytes():
                    raise UploadError(413, f"File exceeds the {max_mb()} MB limit")
                digest.update(block)
                out.write(block)
        if size == 0:
            raise UploadError(400, "The file is empty")
        is_pdf = looks_like_pdf(head)
        if kind == "pdf" and not is_pdf:
            raise UploadError(415, "The content is not a PDF, despite the .pdf extension")
        if kind != "pdf" and (is_pdf or not looks_like_html(head)):
            raise UploadError(415, "The content is not HTML, despite the extension")
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    return StoredUpload(tmp, directory / f"{digest.hexdigest()}{ext}", name, kind, size)


def is_inside_upload_dir(path: str | Path) -> bool:
    """True only for files this API stored; files ingested by the CLI are never deleted."""
    try:
        return Path(path).resolve().is_relative_to(upload_dir())
    except OSError:
        return False


def remove_stored_file(path: str | Path) -> None:
    if is_inside_upload_dir(path):
        Path(path).unlink(missing_ok=True)

