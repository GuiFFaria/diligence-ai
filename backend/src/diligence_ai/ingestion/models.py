from dataclasses import dataclass


@dataclass(frozen=True)
class Section:
    """A contiguous block of source text with a citation anchor."""

    label: str
    text: str
    page: int | None = None


@dataclass(frozen=True)
class Chunk:
    ordinal: int
    section: str
    page: int | None
    text: str
