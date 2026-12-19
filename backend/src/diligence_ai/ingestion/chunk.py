import re

from diligence_ai.ingestion.models import Chunk, Section

# Legal text is cut at the end of a sentence, or just before a lettered clause "(a)" / "(ii)" or a
# quoted defined term, so a covenant is not separated from its threshold by an arbitrary cut.
_CLAUSE_BOUNDARY = re.compile(
    r"(?<=[.;:])\s+(?=\((?:[a-z]{1,4}|\d{1,2})\)\s)"  # ". (b) ..."
    r"|(?<=\.)\s+(?=[A-Z“\"])"  # sentence end before a capital or a quoted term
    r"|(?<=;)\s+(?=(?:and|or)\b)"
)


def _split(text: str, max_chars: int, overlap: int) -> list[str]:
    """Split on paragraph boundaries, falling back to hard cuts for huge lines."""
    pieces: list[str] = []
    current = ""
    for line in text.splitlines():
        while len(line) > max_chars:
            if current:
                pieces.append(current)
                current = ""
            pieces.append(line[:max_chars])
            line = line[max_chars - overlap :]
        if len(current) + len(line) + 1 > max_chars and current:
            pieces.append(current)
            current = current[-overlap:] if overlap else ""
        current = f"{current}\n{line}" if current else line
    if current.strip():
        pieces.append(current)
    return [p.strip() for p in pieces if p.strip()]


MIN_CHUNK_CHARS = 150


def _pieces(text: str, max_chars: int) -> list[str]:
    """Break text into clause-sized pieces, each at most max_chars, cutting only at whitespace."""
    pieces: list[str] = []
    for line in text.splitlines():
        parts = _CLAUSE_BOUNDARY.split(line) if len(line) > max_chars else [line]
        for part in parts:
            while len(part) > max_chars:
                cut = part.rfind(" ", 0, max_chars)
                cut = cut if cut > max_chars // 2 else max_chars
                pieces.append(part[:cut])
                part = part[cut:].lstrip()
            if part.strip():
                pieces.append(part)
    return pieces


def _split_contract(text: str, max_chars: int) -> list[str]:
    """Pack clause-sized pieces into chunks up to max_chars without overlap or mid-word cuts."""
    chunks: list[str] = []
    current = ""
    for piece in _pieces(text, max_chars):
        if current and len(current) + len(piece) + 1 > max_chars:
            room = max_chars - len(current) - 1
            if len(current) < MIN_CHUNK_CHARS and room > 0:
                # Do not strand a heading alone: fill the chunk from the front of the next piece.
                cut = piece.rfind(" ", 0, room)
                if cut > 0:
                    current = f"{current}\n{piece[:cut]}"
                    piece = piece[cut:].lstrip()
            chunks.append(current)
            current = ""
        current = f"{current}\n{piece}" if current else piece
    if current.strip():
        chunks.append(current)
    return [c.strip() for c in chunks if c.strip()]


def chunk_sections(
    sections: list[Section], max_chars: int = 1500, overlap: int = 200, title: str = ""
) -> list[Chunk]:
    """Split sections into chunks. `title` names the document for contract context."""
    if overlap >= max_chars:
        raise ValueError("overlap must be smaller than max_chars")
    chunks: list[Chunk] = []
    for section in sections:
        split = (
            _split_contract(section.text, max_chars)
            if section.kind == "contract"
            else _split(section.text, max_chars, overlap)
        )
        for piece in split:
            # Near-identical clauses recur across agreements, so the embedding also sees which
            # agreement and which section a clause comes from.
            context = f"{title} | {section.label}" if section.kind == "contract" and title else ""
            chunks.append(
                Chunk(ordinal=len(chunks), section=section.label, page=section.page, text=piece,
                      context=context)
            )
    return chunks
