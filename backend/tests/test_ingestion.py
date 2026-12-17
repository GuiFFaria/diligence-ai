from pathlib import Path

import pymupdf
import pytest

from diligence_ai.ingestion.chunk import chunk_sections
from diligence_ai.ingestion.models import Section
from diligence_ai.ingestion.parse import parse_file, parse_html, parse_pdf


def test_chunks_respect_max_size_and_keep_citation() -> None:
    text = "\n".join(f"Sentence number {i} about revenue concentration." for i in range(200))
    chunks = chunk_sections([Section("Item 1A. Risk Factors", text, page=7)], 500, 50)
    assert len(chunks) > 1
    assert all(len(c.text) <= 500 for c in chunks)
    assert {c.section for c in chunks} == {"Item 1A. Risk Factors"}
    assert [c.ordinal for c in chunks] == list(range(len(chunks)))


def test_chunker_splits_giant_single_line() -> None:
    chunks = chunk_sections([Section("S", "x" * 5000)], 1000, 100)
    assert len(chunks) >= 5
    assert all(len(c.text) <= 1000 for c in chunks)


def test_chunker_rejects_bad_overlap() -> None:
    with pytest.raises(ValueError):
        chunk_sections([Section("S", "text")], 100, 100)


def test_parse_html_splits_on_items_and_keeps_table_rows(tmp_path: Path) -> None:
    filler = "Lorem ipsum dolor sit amet. " * 20
    html = f"""<html><head><title>x</title></head><body>
    <p>Item 1. Business</p><p>{filler}</p>
    <p>Item 1. Business (Continued)</p><p>{filler}</p>
    <p>ITEM 7.</p>
    <table><tr><td>Revenue</td><td>$1,000</td></tr></table><p>{filler}</p>
    </body></html>"""
    path = tmp_path / "f.htm"
    path.write_text(html)
    sections = parse_html(path)
    assert [s.label for s in sections] == [
        "Item 1. Business",
        "Item 7. Management's Discussion and Analysis",
    ]
    assert sections[0].text.count("Lorem") == 40  # "(Continued)" header did not split it
    assert "Revenue | $1,000" in sections[1].text


def test_parse_pdf_returns_one_section_per_page(tmp_path: Path) -> None:
    path = tmp_path / "doc.pdf"
    doc = pymupdf.open()
    for n in (1, 2):
        doc.new_page().insert_text((72, 72), f"Change of control clause on page {n}")
    doc.save(path)
    sections = parse_pdf(path)
    assert [s.page for s in sections] == [1, 2]
    assert "page 2" in sections[1].text


def test_parse_file_rejects_unknown_type(tmp_path: Path) -> None:
    with pytest.raises(ValueError):
        parse_file(tmp_path / "x.docx")
