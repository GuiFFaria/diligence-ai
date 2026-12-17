from dataclasses import dataclass
from html import escape

from diligence_ai.retrieval.search import Hit

SNIPPET_CHARS = 600


@dataclass(frozen=True)
class Citation:
    index: int
    document: str
    section: str
    page: int | None
    snippet: str


def citation_for(hits: list[Hit], index: int) -> Citation:
    """Citation for the 1-based source number `index`."""
    h = hits[index - 1]
    return Citation(index, h.document, h.section, h.page, h.content[:SNIPPET_CHARS])


def format_sources(hits: list[Hit]) -> str:
    # Escaping keeps document text from closing the tag early and spoofing a new source.
    blocks = []
    for i, h in enumerate(hits, start=1):
        attrs = f'id="{i}" document="{escape(h.document)}" section="{escape(h.section)}"'
        if h.page:
            attrs += f' page="{h.page}"'
        blocks.append(f"<source {attrs}>\n{escape(h.content, quote=False)}\n</source>")
    return "\n\n".join(blocks)
