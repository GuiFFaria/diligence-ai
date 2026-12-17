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


def parse_html(path: Path) -> list[Section]:
    """Split an SEC filing into sections at 'Item N.' headings."""
    text = _html_to_text(path.read_text(encoding="utf-8", errors="ignore"))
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
