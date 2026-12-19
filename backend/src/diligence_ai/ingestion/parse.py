import re
import warnings
from pathlib import Path

import pymupdf
from bs4 import BeautifulSoup, NavigableString, XMLParsedAsHTMLWarning

from diligence_ai.ingestion.models import Section

MIN_SECTION_CHARS = 200
_ITEM_RE = re.compile(r"^\s*item\s+(\d+[a-c]?)\b\.?", re.IGNORECASE)

# Standard Form 10-K item titles, so labels stay clean and consistent.
ITEM_TITLES = {
    "1": "Business",
    "1A": "Risk Factors",
    "1B": "Unresolved Staff Comments",
    "1C": "Cybersecurity",
    "2": "Properties",
    "3": "Legal Proceedings",
    "4": "Mine Safety Disclosures",
    "5": "Market for Registrant's Common Equity",
    "6": "[Reserved]",
    "7": "Management's Discussion and Analysis",
    "7A": "Quantitative and Qualitative Disclosures About Market Risk",
    "8": "Financial Statements and Supplementary Data",
    "9": "Changes in and Disagreements with Accountants",
    "9A": "Controls and Procedures",
    "9B": "Other Information",
    "10": "Directors, Executive Officers and Corporate Governance",
    "11": "Executive Compensation",
    "12": "Security Ownership",
    "13": "Certain Relationships and Related Transactions",
    "14": "Principal Accountant Fees and Services",
    "15": "Exhibits and Financial Statement Schedules",
    "16": "Form 10-K Summary",
}


def _item_label(number: str) -> str:
    number = number.upper()
    title = ITEM_TITLES.get(number)
    return f"Item {number}. {title}" if title else f"Item {number}"


def parse_pdf(path: Path) -> list[Section]:
    """One section per page, so citations can point at an exact page."""
    sections: list[Section] = []
    with pymupdf.open(path) as doc:
        for number, page in enumerate(doc, start=1):
            text = page.get_text().strip()
            if text:
                sections.append(Section(label=f"Page {number}", text=text, page=number))
    return sections


def _html_to_text(html: str) -> str:
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", XMLParsedAsHTMLWarning)
        soup = BeautifulSoup(html, "lxml")
    for tag in soup(["script", "style", "head"]):
        tag.decompose()
    for hidden in soup.find_all(style=re.compile(r"display:\s*none", re.IGNORECASE)):
        hidden.decompose()
    # Keep table rows on one line so figures stay next to their labels.
    for row in soup.find_all("tr"):
        if row.parent is None:
            continue
        cells = [c.get_text(" ", strip=True) for c in row.find_all(["td", "th"])]
        line = " | ".join(c for c in cells if c)
        row.replace_with(NavigableString(f"\n{line}\n"))
    text = soup.get_text("\n")
    text = text.replace("\xa0", " ")
    return re.sub(r"\n\s*\n+", "\n", text)


_SECTION_REF_RE = re.compile(r"\bSection\s+\d+\.\d+", re.IGNORECASE)
_CONTRACT_TITLE_RE = re.compile(
    r"credit agreement|loan agreement|indenture|note purchase agreement|security agreement",
    re.IGNORECASE,
)


def looks_like_contract(text: str) -> bool:
    """A financing agreement: named as one near the top and full of 'Section N.NN' references."""
    return bool(_CONTRACT_TITLE_RE.search(text[:3000])) and len(_SECTION_REF_RE.findall(text)) >= 30


# "Section 7.08 Financial Covenants." as a heading: number, a capitalised title of at most one
# line, then a period. Inline elements in filings put newlines between the three parts, so
# whitespace is flexible. Cross-references ("pursuant to Section 7.08.") have no such title, and
# any that slip through are rejected by the in-order check in parse_contract.
_SECTION_HEADING_RE = re.compile(
    r"\b(?P<kw>SECTION|Section)\s+(?P<art>\d{1,2})\.(?P<num>\d{1,2})\s*\.?\s+"
    r"(?P<title>[A-Z“\"\[][^.\n]{2,110}?)\s*\.(?!\d)"
)
# Table-of-contents rows: dot leaders, or the title followed by page numbers and the next entry.
_TOC_TAIL_RE = re.compile(r"\s*(?:\.{2,}|\d{1,3}(?:\s+\d{1,3})?\s+(?:SECTION|Section|ARTICLE|Article)\b)")
_TOC_RE = re.compile(r"table\s+of\s+contents", re.IGNORECASE)
# "... permitted under Section 7.02 Liens." is a reference, not the heading of Section 7.02.
_REFERENCE_LEAD_RE = re.compile(
    r"\b(?:under|to|with|in|of|by|and|or|see|also|this|such|from|per|within)\s+$", re.IGNORECASE
)
_ROMAN = [
    (50, "L"), (40, "XL"), (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I"),
]


def _roman(n: int) -> str:
    out = ""
    for value, symbol in _ROMAN:
        while n >= value:
            out += symbol
            n -= value
    return out


def _join_inline_breaks(text: str) -> str:
    """Undo line breaks that inline HTML elements leave inside defined terms and clause markers.

    Filings wrap each defined term and each '(a)' in its own element, so the plain text reads
    '“\nChange of Control\n” means' and '(a)\nthe Borrower'. Joining them keeps a definition
    or clause on one line, where it can be quoted and matched.
    """
    text = re.sub(r"“[ \t]*\n[ \t]*", "“", text)
    text = re.sub(r"[ \t]*\n[ \t]*”", "”", text)
    return re.sub(r"(?m)^(\((?:[a-z]{1,4}|\d{1,2})\))[ \t]*\n[ \t]*(?=\S)", r"\1 ", text)


def parse_contract(text: str) -> list[Section]:
    """Split a credit agreement or indenture at 'Section N.NN Title.' headings.

    Each section is labelled with its article and heading, so a citation reads
    'Article VII, Section 7.08 Financial Covenants'. The cover page stays as 'Preamble' and
    the table of contents is dropped. Headings must be numbered in order, which rejects
    cross-references and stray matches.
    """
    text = _join_inline_breaks(text)
    found: list[tuple[int, int, int, str]] = []  # start, article, number, title
    last = (0, 0)
    for m in _SECTION_HEADING_RE.finditer(text):
        art, num = int(m["art"]), int(m["num"])
        if _TOC_TAIL_RE.match(text, m.end()) or _REFERENCE_LEAD_RE.search(
            text[max(0, m.start() - 12) : m.start()]
        ):
            continue
        # Next in sequence: a later section of this article, or the start of a later article
        # (a few may be skipped if their headings did not parse).
        in_order = (art == last[0] and num > last[1]) or (last[0] < art <= last[0] + 3 and num <= 2)
        if not in_order:
            continue
        found.append((m.start("kw"), art, num, m["title"].strip()))
        last = (art, num)
    if len(found) < 5:
        return [Section(label="Preamble", text=text.strip(), kind="contract")]

    sections: list[Section] = []
    front = text[: found[0][0]]
    toc = _TOC_RE.search(front)
    # Keep the cover page and parties; drop the contents list that follows the title.
    cover = front[: toc.start()] if toc else front
    if cover.strip():
        sections.append(Section(label="Preamble", text=cover.strip(), kind="contract"))
    for i, (start, art, num, title) in enumerate(found):
        end = found[i + 1][0] if i + 1 < len(found) else len(text)
        label = f"Article {_roman(art)}, Section {art}.{num:02d} {title}"
        sections.append(Section(label=label, text=text[start:end].strip(), kind="contract"))
    return sections


def parse_html(path: Path) -> list[Section]:
    """Split an SEC filing into sections at 'Item N.' headings."""
    text = _html_to_text(path.read_text(encoding="utf-8", errors="ignore"))
    # A few stray "Item 1." lines (schedules in an agreement) do not make a 10-K.
    items = {m[1].upper() for line in text.splitlines() if (m := _ITEM_RE.match(line)) and len(line) < 120}
    if len(items) < 3 and looks_like_contract(text):
        return parse_contract(text)
    sections: list[Section] = []
    label, key, buffer = "Preamble", None, []

    def flush() -> None:
        body = "\n".join(buffer).strip()
        if len(body) >= MIN_SECTION_CHARS:  # drops table-of-contents stubs
            sections.append(Section(label=label, text=body))

    for line in text.splitlines():
        match = _ITEM_RE.match(line)
        is_heading = match and len(line) < 120 and " | " not in line  # not a TOC row
        if not is_heading:
            buffer.append(line)
            continue
        if match.group(1).upper() == key:
            continue  # running page header such as "Item 1A. ... (Continued)"
        flush()
        key = match.group(1).upper()
        label, buffer = _item_label(key), []
    flush()
    return sections


def parse_file(path: Path) -> list[Section]:
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        return parse_pdf(path)
    if suffix in {".htm", ".html"}:
        return parse_html(path)
    raise ValueError(f"Unsupported file type: {path.suffix}")
