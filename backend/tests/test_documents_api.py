"""Upload, status and delete endpoints against real Postgres, in a transaction that is rolled back.

The API opens its own connections, so `connect` is swapped for one shared test connection whose
commit is a no-op. Skipped when no database is reachable.
"""

from contextlib import contextmanager
from pathlib import Path

import psycopg
import pymupdf
import pytest
from fastapi.testclient import TestClient

from diligence_ai import documents as docs
from diligence_ai.api import main
from diligence_ai.config import settings
from diligence_ai.db import connect, init_schema
from diligence_ai.ingestion import pipeline, upload

client = TestClient(main.app)
FILLER = "Change of control provisions require lender consent. " * 8
HTML = f"<html><head><title>t</title></head><body><p>{FILLER}</p></body></html>".encode()


def make_pdf(text: str = FILLER) -> bytes:
    doc = pymupdf.open()
    doc.new_page().insert_text((72, 72), text[:80])
    return doc.tobytes()


class SharedConn:
    """Delegates to the test connection but never ends its transaction."""

    def __init__(self, conn: psycopg.Connection) -> None:
        self._conn = conn

    def commit(self) -> None:
        pass

    def rollback(self) -> None:
        pass

    def __getattr__(self, name: str):
        return getattr(self._conn, name)


class FakeEmbedder:
    def embed_many(self, texts: list[str]) -> list[list[float]]:
        return [[0.1] * 768 for _ in texts]


class BrokenEmbedder:
    def embed_many(self, texts: list[str]) -> list[list[float]]:
        raise ConnectionError("Ollama is down")


@pytest.fixture
def uploads(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path / "uploads"))
    monkeypatch.setattr(settings, "max_upload_mb", 1)
    return tmp_path / "uploads"


@pytest.fixture
def db(uploads: Path, monkeypatch: pytest.MonkeyPatch):
    try:
        init_schema()
        real = connect()
    except psycopg.OperationalError:
        pytest.skip("Postgres not reachable")
    real.execute("SELECT 1")  # open the transaction so later `transaction()` blocks are savepoints
    shared = SharedConn(real)

    @contextmanager
    def fake_connect():
        yield shared

    monkeypatch.setattr(main, "connect", fake_connect)
    monkeypatch.setattr(pipeline, "connect", fake_connect)
    monkeypatch.setattr(pipeline, "OllamaProvider", FakeEmbedder)
    yield shared
    real.rollback()
    real.close()


@pytest.fixture
def no_db(monkeypatch: pytest.MonkeyPatch, uploads: Path) -> None:
    def boom():
        raise AssertionError("a rejected upload must not touch the database")

    monkeypatch.setattr(main, "connect", boom)


def post(name: str, data: bytes, content_type: str = "application/octet-stream"):
    return client.post("/documents", files={"file": (name, data, content_type)})


def stored_files(directory: Path) -> list[Path]:
    return sorted(directory.glob("*")) if directory.exists() else []


# --- validation: none of these may reach the database or leave files behind -----------------


@pytest.mark.parametrize("name", ["notes.txt", "run.exe", "archive.pdf.zip", "noextension", ".pdf"])
def test_unsupported_extension_is_415(no_db, uploads: Path, name: str) -> None:
    res = post(name, make_pdf())
    assert res.status_code == 415
    assert stored_files(uploads) == []


def test_html_renamed_to_pdf_is_rejected(no_db, uploads: Path) -> None:
    assert post("report.pdf", HTML).status_code == 415
    assert stored_files(uploads) == []


def test_pdf_renamed_to_html_is_rejected(no_db, uploads: Path) -> None:
    assert post("report.html", make_pdf()).status_code == 415


def test_binary_junk_is_rejected_under_both_extensions(no_db, uploads: Path) -> None:
    junk = b"\x00\x01\x02MZ\x90\x00" * 100
    assert post("a.pdf", junk).status_code == 415
    assert post("a.htm", junk).status_code == 415
    assert stored_files(uploads) == []


def test_plain_text_with_html_extension_is_rejected(no_db) -> None:
    assert post("a.html", b"just some words, no markup at all").status_code == 415


def test_empty_file_is_400(no_db) -> None:
    assert post("a.pdf", b"").status_code == 400


def test_oversize_is_413_and_leaves_no_temp_file(no_db, uploads: Path) -> None:
    big = b"%PDF-" + b"0" * (1024 * 1024)
    assert post("big.pdf", big).status_code == 413
    assert stored_files(uploads) == []


def test_missing_file_field_is_422() -> None:
    assert client.post("/documents").status_code == 422


# --- filename handling ----------------------------------------------------------------------


@pytest.mark.parametrize(
    ("raw", "name", "ext"),
    [
        ("../../etc/passwd.pdf", "passwd", ".pdf"),
        ("..\\..\\evil.HTML", "evil", ".html"),
        ("/abs/path/Ford 10-K.htm", "Ford 10-K", ".htm"),
        ("we<ird>;$(rm).pdf", "we_ird_rm", ".pdf"),
        ("...pdf", "document", ".pdf"),
        (None, "document", ""),
    ],
)
def test_split_filename_never_keeps_path_parts(raw: str | None, name: str, ext: str) -> None:
    got_name, got_ext = upload.split_filename(raw)
    assert "/" not in got_name and "\\" not in got_name and ".." not in got_name
    assert got_ext == ext
    assert got_name == name


def test_traversal_filename_is_stored_under_a_content_hash(db, uploads: Path) -> None:
    res = post("../../../escape.pdf", make_pdf())
    assert res.status_code == 202
    assert res.json()["name"] == "escape"
    (path,) = stored_files(uploads)
    assert path.parent == uploads.resolve() and path.name.endswith(".pdf")
    assert "escape" not in path.name
    assert not (uploads.parent / "escape.pdf").exists()


# --- duplicates -----------------------------------------------------------------------------


def test_same_content_twice_is_409(db) -> None:
    data = make_pdf("alpha " * 30)  # PyMuPDF output differs per call, so reuse the bytes
    first = post("one.pdf", data)
    again = post("other-name.pdf", data)
    assert first.status_code == 202 and again.status_code == 409
    assert f"document {first.json()['id']}" in again.json()["detail"]


def test_same_name_different_content_is_409(db, uploads: Path) -> None:
    assert post("pytest-dup.pdf", make_pdf("alpha " * 30)).status_code == 202
    res = post("pytest-dup.pdf", make_pdf("beta " * 30))
    assert res.status_code == 409 and "pytest-dup" in res.json()["detail"]
    assert len(stored_files(uploads)) == 1  # the rejected content was not kept


def test_a_failed_document_is_replaced_by_a_retry(db, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(pipeline, "OllamaProvider", BrokenEmbedder)
    first = post("pytest-retry.pdf", make_pdf()).json()
    assert docs.get_document(db, first["id"])["status"] == "failed"
    monkeypatch.setattr(pipeline, "OllamaProvider", FakeEmbedder)
    second = post("pytest-retry.pdf", make_pdf())
    assert second.status_code == 202 and second.json()["id"] != first["id"]
    assert client.get(f"/documents/{first['id']}").status_code == 404
    assert client.get(f"/documents/{second.json()['id']}").json()["status"] == "ready"


# --- status transitions ---------------------------------------------------------------------


def test_upload_returns_processing_then_background_makes_it_ready(
    db, monkeypatch: pytest.MonkeyPatch
) -> None:
    queued: list[tuple] = []
    monkeypatch.setattr(main, "process_document", lambda *a: queued.append(a))
    res = post("pytest-flow.pdf", make_pdf())
    assert res.status_code == 202
    body = res.json()
    assert body["status"] == "processing" and body["chunks"] == 0 and body["error"] is None
    assert client.get(f"/documents/{body['id']}").json()["status"] == "processing"

    (doc_id, path), = queued  # the task the API scheduled
    pipeline.run_ingestion(db, FakeEmbedder(), doc_id, Path(path))
    done = client.get(f"/documents/{doc_id}").json()
    assert done["status"] == "ready" and done["chunks"] >= 1 and done["error"] is None


def test_background_task_runs_after_the_response(db) -> None:
    res = post("pytest-bg.html", HTML)
    assert res.status_code == 202
    assert client.get(f"/documents/{res.json()['id']}").json()["status"] == "ready"


def test_failed_ingestion_is_visible_and_leaves_no_chunks(
    db, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(pipeline, "OllamaProvider", BrokenEmbedder)
    doc_id = post("pytest-broken.pdf", make_pdf()).json()["id"]
    got = client.get(f"/documents/{doc_id}").json()
    assert got["status"] == "failed" and "Ollama is down" in got["error"] and got["chunks"] == 0


def test_pdf_without_text_fails_with_a_clear_message(db) -> None:
    blank = pymupdf.open()
    blank.new_page()
    doc_id = post("pytest-scan.pdf", blank.tobytes()).json()["id"]
    got = client.get(f"/documents/{doc_id}").json()
    assert got["status"] == "failed" and "OCR" in got["error"]


def test_corrupt_pdf_with_valid_header_fails_not_crashes(db) -> None:
    doc_id = post("pytest-corrupt.pdf", b"%PDF-1.7\n" + b"garbage " * 50).json()["id"]
    got = client.get(f"/documents/{doc_id}").json()
    assert got["status"] == "failed" and got["error"]


def test_unknown_document_is_404(db) -> None:
    assert client.get("/documents/999999999").status_code == 404


def test_restart_marks_orphaned_processing_documents_failed(db) -> None:
    doc_id = docs.create_processing(db, "pytest-orphan", str(Path("/x/orphan.pdf")), "pdf")
    assert docs.fail_interrupted(db) >= 1
    got = docs.get_document(db, doc_id)
    assert got["status"] == "failed" and "restart" in got["error"]


def test_rows_from_before_the_status_column_count_as_ready(db) -> None:
    doc_id = db.execute(  # the old INSERT, without status
        "INSERT INTO documents (name, source_path, kind) VALUES ('pytest-old', '/x/old.htm', 'htm')"
        " RETURNING id"
    ).fetchone()[0]
    assert client.get(f"/documents/{doc_id}").json()["status"] == "ready"
    listed = {d["name"]: d for d in client.get("/documents").json()}
    assert listed["pytest-old"]["status"] == "ready"


# --- delete ---------------------------------------------------------------------------------


def test_delete_removes_row_chunks_extractions_and_file(db, uploads: Path) -> None:
    doc_id = post("pytest-del.html", HTML).json()["id"]
    db.execute(
        "INSERT INTO extractions (document_id, field, status, payload) VALUES (%s, 'covenants',"
        " 'found', '{}')",
        (doc_id,),
    )
    assert db.execute("SELECT count(*) FROM chunks WHERE document_id = %s", (doc_id,)).fetchone()[0]
    assert len(stored_files(uploads)) == 1

    assert client.delete(f"/documents/{doc_id}").status_code == 204
    for table in ("chunks", "extractions"):
        count = db.execute(f"SELECT count(*) FROM {table} WHERE document_id = %s", (doc_id,))
        assert count.fetchone()[0] == 0
    assert client.get(f"/documents/{doc_id}").status_code == 404
    assert stored_files(uploads) == []
    assert client.delete(f"/documents/{doc_id}").status_code == 404


def test_cannot_delete_while_processing(db, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main, "process_document", lambda *a: None)
    doc_id = post("pytest-busy.pdf", make_pdf()).json()["id"]
    res = client.delete(f"/documents/{doc_id}")
    assert res.status_code == 409
    assert client.get(f"/documents/{doc_id}").status_code == 200


def test_delete_never_touches_files_outside_the_upload_dir(db, tmp_path: Path) -> None:
    cli_file = tmp_path / "raw" / "ford-10k.htm"
    cli_file.parent.mkdir()
    cli_file.write_bytes(HTML)
    doc_id = db.execute(
        "INSERT INTO documents (name, source_path, kind) VALUES ('pytest-cli', %s, 'htm')"
        " RETURNING id",
        (str(cli_file),),
    ).fetchone()[0]
    assert client.delete(f"/documents/{doc_id}").status_code == 204
    assert cli_file.exists()


def test_list_reports_status_and_chunk_counts(db) -> None:
    post("pytest-list.html", HTML)
    row = next(d for d in client.get("/documents").json() if d["name"] == "pytest-list")
    assert row["status"] == "ready" and row["chunks"] >= 1 and row["kind"] == "html"


def test_failure_to_store_the_file_does_not_leave_a_stuck_processing_row(
    db, monkeypatch: pytest.MonkeyPatch
) -> None:
    def broken_replace(self, target):
        raise OSError(28, "No space left on device")

    monkeypatch.setattr(Path, "replace", broken_replace)
    res = post("pytest-nospace.pdf", make_pdf())
    assert res.status_code == 500
    row = next(d for d in docs.list_documents(db) if d["name"] == "pytest-nospace")
    assert row["status"] == "failed"
    assert client.delete(f"/documents/{row['id']}").status_code == 204
