from dataclasses import dataclass


@dataclass(frozen=True)
class Section:
    """A contiguous block of source text with a citation anchor."""

    label: str
    text: str
    page: int | None = None
    kind: str = "prose"  # "contract": split on clause boundaries, never mid-word


@dataclass(frozen=True)
class Chunk:
    ordinal: int
    section: str
    page: int | None
    text: str
    context: str = ""  # prepended to the text when embedding only; never stored or shown

    @property
    def embed_text(self) -> str:
        return f"{self.context}\n{self.text}" if self.context else self.text
