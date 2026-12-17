"""Compare retrieval modes on the labeled question set.

A chunk counts as relevant when it comes from the expected document, matches every regex in
`must_match`, matches none in the optional `exclude`, and is not a table of contents. The labels are independent of the retriever, so they do not favor
any mode. Run from backend/:  uv run python ../evals/run.py
"""

import json
import logging
import re
import sys
import time
from pathlib import Path

from diligence_ai.db import connect
from diligence_ai.llm.ollama import OllamaProvider
from diligence_ai.retrieval.search import Mode, search

HERE = Path(__file__).parent
MODES: list[Mode] = ["vector", "keyword", "hybrid", "hybrid_rerank"]
K = 10


def load_questions() -> list[dict]:
    lines = (HERE / "datasets" / "questions.jsonl").read_text().splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def looks_like_toc(text: str) -> bool:
    """Table-of-contents chunks list headings with page numbers and answer nothing."""
    return len(re.findall(r"\|\s*\d{1,3}\s*$", text, re.MULTILINE)) >= 5


def matches(q: dict, content: str) -> bool:
    return (
        all(re.search(p, content, re.IGNORECASE) for p in q["must_match"])
        and not any(re.search(p, content, re.IGNORECASE) for p in q.get("exclude", []))
        and not looks_like_toc(content)
    )


def is_relevant(q: dict, document: str, content: str) -> bool:
    return document == q["document"] and matches(q, content)


def gold_count(conn, q: dict) -> int:
    rows = conn.execute(
        "SELECT c.content FROM chunks c JOIN documents d ON d.id = c.document_id"
        " WHERE d.name = %s",
        (q["document"],),
    ).fetchall()
    return sum(matches(q, r[0]) for r in rows)


def evaluate(conn, provider, questions: list[dict], mode: Mode) -> dict:
    hit1 = hit5 = hit10 = 0
    rr = 0.0
    started = time.perf_counter()
    for q in questions:
        hits = search(conn, provider, q["question"], mode, K)
        rank = next(
            (i for i, h in enumerate(hits, 1) if is_relevant(q, h.document, h.content)), None
        )
        if rank:
            rr += 1 / rank
            hit1 += rank == 1
            hit5 += rank <= 5
            hit10 += 1
    n = len(questions)
    return {
        "mode": mode,
        "hit@1": hit1 / n,
        "hit@5": hit5 / n,
        "hit@10": hit10 / n,
        "mrr": rr / n,
        "ms/query": (time.perf_counter() - started) * 1000 / n,
    }


def main() -> None:
    logging.getLogger("httpx").setLevel(logging.WARNING)
    questions = load_questions()
    provider = OllamaProvider()
    with connect() as conn:
        empty = [q["id"] for q in questions if gold_count(conn, q) == 0]
        if empty:
            sys.exit(f"Questions with no relevant chunk in the corpus (fix labels): {empty}")
        modes = [m for m in sys.argv[1:]] or MODES
        results = [evaluate(conn, provider, questions, m) for m in modes]

    lines = [
        f"Questions: {len(questions)}  |  chunks per query: top {K}\n",
        "| mode | hit@1 | hit@5 | hit@10 | MRR | ms/query |",
        "|---|---|---|---|---|---|",
    ]
    for r in results:
        lines.append(
            f"| {r['mode']} | {r['hit@1']:.2f} | {r['hit@5']:.2f} | {r['hit@10']:.2f} |"
            f" {r['mrr']:.3f} | {r['ms/query']:.0f} |"
        )
    report = "\n".join(lines)
    print(report)
    if modes == MODES:
        (HERE / "results.md").write_text(report + "\n")


if __name__ == "__main__":
    main()
