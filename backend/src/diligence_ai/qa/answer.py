import re
from collections.abc import Callable
from dataclasses import dataclass

from diligence_ai.llm.base import LLMProvider
from diligence_ai.retrieval.search import Hit

NOT_FOUND_TOKEN = "NOT_FOUND"
NOT_FOUND_MESSAGE = "I could not find this in the provided documents."
SNIPPET_CHARS = 600

SYSTEM_PROMPT = f"""You are a due-diligence analyst. Answer the question using ONLY the \
numbered sources provided.

Rules:
- Cite every claim with its source number in square brackets, like [1] or [2][3].
- If the sources do not contain the answer, reply with exactly {NOT_FOUND_TOKEN} and nothing else.
- Never use outside knowledge and never guess. Quote figures exactly as written in the sources.
- Be concise."""

_CITATION_RE = re.compile(r"\[(\d+)\]")


@dataclass(frozen=True)
class Citation:
    index: int
    document: str
    section: str
    page: int | None
    snippet: str


@dataclass(frozen=True)
class Answer:
    text: str
    found: bool  # False when the documents do not support an answer
    grounded: bool  # True when the answer cites at least one real source
    citations: list[Citation]


def _format_sources(hits: list[Hit]) -> str:
    blocks = []
    for i, h in enumerate(hits, start=1):
        where = f"{h.document}, {h.section}" + (f", page {h.page}" if h.page else "")
        blocks.append(f"[{i}] ({where})\n{h.content}")
    return "\n\n".join(blocks)


def _not_found() -> Answer:
    return Answer(text=NOT_FOUND_MESSAGE, found=False, grounded=False, citations=[])


def answer_question(
    question: str,
    retrieve: Callable[[str], list[Hit]],
    provider: LLMProvider,
) -> Answer:
    hits = retrieve(question)
    if not hits:
        return _not_found()

    user = f"Sources:\n\n{_format_sources(hits)}\n\nQuestion: {question}"
    raw = provider.chat(SYSTEM_PROMPT, user).strip()
    if raw.upper().startswith(NOT_FOUND_TOKEN):
        return _not_found()

    # Keep only citations that point at a real source; drop invented numbers.
    cited: list[int] = []
    for match in _CITATION_RE.findall(raw):
        n = int(match)
        if 1 <= n <= len(hits) and n not in cited:
            cited.append(n)
    text = _CITATION_RE.sub(
        lambda m: m.group(0) if 1 <= int(m.group(1)) <= len(hits) else "", raw
    ).strip()

    citations = [
        Citation(
            index=n,
            document=hits[n - 1].document,
            section=hits[n - 1].section,
            page=hits[n - 1].page,
            snippet=hits[n - 1].content[:SNIPPET_CHARS],
        )
        for n in cited
    ]
    return Answer(text=text, found=True, grounded=bool(citations), citations=citations)
