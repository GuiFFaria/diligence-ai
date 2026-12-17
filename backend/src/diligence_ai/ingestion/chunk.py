from diligence_ai.ingestion.models import Chunk, Section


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


def chunk_sections(
    sections: list[Section], max_chars: int = 1500, overlap: int = 200
) -> list[Chunk]:
    if overlap >= max_chars:
        raise ValueError("overlap must be smaller than max_chars")
    chunks: list[Chunk] = []
    for section in sections:
        for piece in _split(section.text, max_chars, overlap):
            chunks.append(
                Chunk(ordinal=len(chunks), section=section.label, page=section.page, text=piece)
            )
    return chunks
