from pathlib import Path

from diligence_ai.extraction import extractor
from diligence_ai.extraction.schemas import FIELDS
from diligence_ai.ingestion.chunk import chunk_sections
from diligence_ai.ingestion.models import Chunk, Section
from diligence_ai.ingestion.parse import (
    _join_inline_breaks,
    looks_like_contract,
    parse_contract,
    parse_html,
)
from diligence_ai.retrieval.search import Hit

BODY = "The Borrower shall comply with this Section and keep records. " * 6


def agreement(*, toc: str = "dots") -> str:
    contents = {
        "dots": (
            "Section 1.01 Defined Terms .......... 1\n"
            "Section 7.08 Financial Covenants .......... 177\n"
        ),
        "pages": (
            "SECTION 1.01 Defined Terms. 1 3 SECTION 7.01 Liens. 145 147 "
            "SECTION 7.02 Investments. 150 152\n"
        ),
    }[toc]
    return (
        "CREDIT AGREEMENT dated as of February 28, 2023 among the Borrower and the Lenders.\n"
        f"TABLE OF CONTENTS\n{contents}"
        "ARTICLE I. Definitions\n"
        f"Section 1.01 Defined Terms.\n{BODY}\n"
        f"Section 1.02 Other Interpretive Provisions.\n{BODY}\n"
        f"Section 1.03 Accounting Terms.\n{BODY}\n"
        "ARTICLE II. Loans\nSection 2.01 Loans. Text.\nARTICLE V. Reps\nSection 5.01 Existence. Text.\n"
        "ARTICLE VII. Negative Covenants\n"
        f"Section 7.01 Indebtedness. {BODY} as permitted under Section 7.02 Liens. See also "
        "Section 1.01 Defined Terms. for definitions.\n"
        f"Section 7.02\nLimitations on Liens\n.\n{BODY}\n"
        "Section 7.03 [Reserved].\n"
        f"Section 7.08 Financial Covenants. (a) The Borrower shall not permit the ratio to "
        f"exceed 4.00 to 1.00. {BODY}\n"
        f"Section 8.01 Events of Default. {BODY}\n"
    )


def test_contract_is_split_at_section_headings_with_article_labels() -> None:
    sections = parse_contract(agreement())
    labels = [s.label for s in sections]
    assert labels[0] == "Preamble"
    assert "Article I, Section 1.01 Defined Terms" in labels
    assert "Article VII, Section 7.08 Financial Covenants" in labels
    assert "Article VIII, Section 8.01 Events of Default" in labels
    assert all(s.kind == "contract" for s in sections)


def test_table_of_contents_rows_are_not_sections_and_are_dropped() -> None:
    for style in ("dots", "pages"):
        sections = parse_contract(agreement(toc=style))
        assert all("........" not in s.text for s in sections), style
        assert sections[0].label == "Preamble" and "TABLE OF CONTENTS" not in sections[0].text


def test_cross_references_and_out_of_order_numbers_are_not_headings() -> None:
    sections = parse_contract(agreement())
    one_oh_one = [s for s in sections if "Section 1.01" in s.label]
    assert len(one_oh_one) == 1  # "See also Section 1.01 Defined Terms." later did not split
    indebtedness = next(s for s in sections if "7.01" in s.label)
    assert "as permitted under Section 7.02 Liens." in indebtedness.text


def test_heading_split_across_lines_and_reserved_sections() -> None:
    labels = [s.label for s in parse_contract(agreement())]
    assert "Article VII, Section 7.02 Limitations on Liens" in labels
    assert "Article VII, Section 7.03 [Reserved]" in labels  # a bracketed title is a heading
    assert any("7.08" in label for label in labels)  # numbering resumed after the gap


def test_too_few_headings_keeps_one_contract_section() -> None:
    sections = parse_contract("CREDIT AGREEMENT\nSection 1.01 Defined Terms. Text.")
    assert len(sections) == 1 and sections[0].kind == "contract"


def test_inline_element_breaks_are_joined() -> None:
    raw = "“\nChange of Control\n” means\n(a)\nthe Borrower ceases\n(b)\n[reserved]"
    assert _join_inline_breaks(raw) == "“Change of Control” means\n(a) the Borrower ceases\n(b) [reserved]"


def test_contract_detection_needs_a_title_and_many_section_references() -> None:
    refs = " ".join(f"Section {i}.01" for i in range(1, 40))
    assert looks_like_contract(f"CREDIT AGREEMENT {refs}")
    assert not looks_like_contract(f"Annual report {refs}")  # not named as a financing agreement
    assert not looks_like_contract("CREDIT AGREEMENT Section 1.01")  # too few references


def test_parse_html_routes_agreements_but_leaves_filings_alone(tmp_path: Path) -> None:
    refs = " ".join(f"Section {i}.01" for i in range(1, 40))
    html = "<html><body>" + "".join(
        f"<p>{line}</p>" for line in agreement().splitlines()
    ) + f"<p>{refs}</p></body></html>"
    path = tmp_path / "ca.htm"
    path.write_text(html)
    assert {s.kind for s in parse_html(path)} == {"contract"}

    filing = tmp_path / "10k.htm"
    filing.write_text(
        "<html><body><p>Item 1. Business</p><p>" + "Revenue grew. " * 40 + "</p></body></html>"
    )
    assert {s.kind for s in parse_html(filing)} == {"prose"}


def test_contract_chunks_never_cut_mid_word_and_start_at_clause_boundaries() -> None:
    clauses = [
        f"({chr(97 + i)}) the Borrower shall not permit leverage to exceed {i}.00 to 1.00."
        for i in range(12)
    ]
    text = "Section 7.08 Financial Covenants. " + " ".join(clauses)  # one giant line
    chunks = chunk_sections([Section("S", text, kind="contract")], max_chars=300)
    assert len(chunks) > 1 and all(len(c.text) <= 300 for c in chunks)
    assert all(c.text.rstrip().endswith(".") for c in chunks)  # ends on a sentence
    assert "to 1.00" in chunks[0].text and "exceed 0.00 to 1.00" in text  # threshold kept
    joined = " ".join(c.text for c in chunks)
    for i in range(12):
        assert f"exceed {i}.00 to 1.00." in joined  # no clause cut from its threshold


def test_prose_chunking_is_unchanged_by_the_contract_path() -> None:
    giant = "".join(f"w{i:04d} " for i in range(600))  # one 4,200-character line
    prose = chunk_sections([Section("S", giant)], 1000, 100)
    assert [len(c.text) for c in prose[:-1]] == [1000] * (len(prose) - 1)  # hard cuts, as before
    assert prose[1].text.startswith(prose[0].text[900:960])  # 100 characters of overlap
    assert all(c.context == "" for c in prose)


def test_a_short_heading_is_not_stranded_alone() -> None:
    text = "Section 7.01 Indebtedness.\n" + "Holdings shall not incur debt " * 40
    chunks = chunk_sections([Section("S", text, kind="contract")], max_chars=400)
    assert len(chunks[0].text) > 150 and chunks[0].text.startswith("Section 7.01")


def test_contract_chunks_carry_the_document_and_section_into_the_embedding_only() -> None:
    chunks = chunk_sections(
        [Section("Article VII, Section 7.08 Financial Covenants", "Text.", kind="contract")],
        title="v2x credit agreement",
    )
    chunk: Chunk = chunks[0]
    assert chunk.text == "Text."  # stored and quoted text is untouched
    assert chunk.embed_text == "v2x credit agreement | Article VII, Section 7.08 Financial Covenants\nText."


def test_contract_trigger_passages_come_before_plain_mentions(monkeypatch) -> None:
    def hit(i: int, text: str) -> Hit:
        return Hit(i, "v2x", "S", None, text, 0.0)

    mention, defined, plain = hit(1, "mentions change of control"), hit(2, "defined"), hit(3, "x")
    calls: dict[str, str] = {}

    def fake_regex(conn, pattern, k, document):
        calls[pattern] = document
        return [defined] if pattern == spec.contract_trigger else [mention]

    spec = FIELDS["change_of_control"]
    monkeypatch.setattr(extractor, "search", lambda *a, **k: [plain])
    monkeypatch.setattr(extractor, "regex_search", fake_regex)
    hits = extractor._gather(None, None, spec, "v2x")
    assert [h.chunk_id for h in hits] == [2, 1, 3]


def test_contract_trigger_matches_defined_term_and_event_of_default_wording() -> None:
    import re

    trig = FIELDS["change_of_control"].contract_trigger
    assert re.search(trig, "“Change of Control” means, and will be deemed to have occurred if", re.IGNORECASE)
    assert re.search(trig, "(k) Change of Control. There occurs any Change of Control.", re.IGNORECASE)
    assert not re.search(trig, "a change of control may affect our pension plans", re.IGNORECASE)
    cov = FIELDS["covenants"].contract_trigger
    assert re.search(cov, "Section 7.08 Financial Covenants.", re.IGNORECASE)
    assert re.search(cov, "Section 7.02 Limitations on Liens.", re.IGNORECASE)
    assert re.search(cov, "permit the Consolidated Total Net Leverage Ratio to be greater", re.IGNORECASE)
    assert not re.search(cov, "our credit facility contains a liquidity covenant", re.IGNORECASE)


def test_a_filing_with_item_headings_is_never_parsed_as_a_contract(tmp_path: Path) -> None:
    refs = " ".join(f"Section {i}.01" for i in range(1, 40))
    body = "Revenue grew. " * 40
    html = (
        "<html><body><p>Annual report on the credit agreement</p>"
        f"<p>Item 1. Business</p><p>{body}</p><p>Item 1A. Risk Factors</p><p>{body}</p>"
        f"<p>Item 7. MD&A</p><p>{body} {refs}</p></body></html>"
    )
    path = tmp_path / "f.htm"
    path.write_text(html)
    assert {s.kind for s in parse_html(path)} == {"prose"}


def test_roman_numerals_cover_forty_and_above() -> None:
    from diligence_ai.ingestion.parse import _roman

    assert [_roman(n) for n in (7, 13, 40, 44)] == ["VII", "XIII", "XL", "XLIV"]


def test_stray_item_lines_in_an_agreement_do_not_turn_it_into_a_filing(tmp_path: Path) -> None:
    refs = " ".join(f"Section {i}.01" for i in range(1, 40))
    lines = agreement().splitlines() + ["Item 1. Initial Commitments", refs]
    path = tmp_path / "ca.htm"
    path.write_text("<html><body>" + "".join(f"<p>{x}</p>" for x in lines) + "</body></html>")
    assert {s.kind for s in parse_html(path)} == {"contract"}
