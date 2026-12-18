"""Extract key terms from ingested documents and store them.

Usage:  uv run python -m diligence_ai.extraction.run [document ...] [--fields a,b] [--no-screen]
"""

import logging
import sys

from diligence_ai.db import connect, init_schema
from diligence_ai.extraction import store
from diligence_ai.extraction.extractor import extract_document
from diligence_ai.extraction.schemas import FIELDS
from diligence_ai.llm.ollama import OllamaProvider


def main(argv: list[str] | None = None) -> None:
    logging.getLogger("httpx").setLevel(logging.WARNING)
    args = argv if argv is not None else sys.argv[1:]
    fields = next((a.split("=", 1)[1].split(",") for a in args if a.startswith("--fields=")), None)
    screen = "--no-screen" not in args
    names = [a for a in args if not a.startswith("--")]
    unknown = [f for f in fields or [] if f not in FIELDS]
    if unknown:
        raise SystemExit(f"Unknown fields {unknown}. Choose from {list(FIELDS)}")

    init_schema()
    provider = OllamaProvider()
    with connect() as conn:
        if not names:
            names = [r[0] for r in conn.execute("SELECT name FROM documents ORDER BY name")]
        for name in names:
            for result in extract_document(conn, provider, name, fields, screen_with_model=screen):
                store.save(conn, result)
                conn.commit()
                print(f"\n{name} / {result.field}: {result.status} ({len(result.items)} items, "
                      f"{result.rejected} rejected)")
                for item in result.items:
                    label = item.data.get("title") or item.data.get("customer") or item.data["summary"]
                    print(f"  [{item.confidence}] {str(label)[:90]}  <{item.section[:28]}>")
                    if item.flags:
                        print(f"        flags: {', '.join(item.flags)}")


if __name__ == "__main__":
    main()
