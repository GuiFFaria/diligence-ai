"""Compare retrieval modes on the labeled question set.

A chunk counts as relevant when it comes from the expected document, matches every regex in
`must_match`, matches none in the optional `exclude`, and is not a table of contents. The labels are independent of the retriever, so they do not favor
any mode. Run from backend/:  uv run python ../evals/run.py

Questions are reported in subsets: the original 10-K questions (no `split` key), and the
generalisation questions about credit agreements and PDFs, split into `gen_dev` (used while
tuning) and `gen_holdout` (not looked at until the end). All questions search the whole
corpus, so adding documents also makes the original questions harder; that is intended.
Hold-out subsets are only printed (and results.md only written) with --reveal-holdout, so
tuning cannot drift toward them by accident.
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

SUBSETS = [
    ("10-K filings (original)", lambda q: "split" not in q),
    ("credit agreements, dev", lambda q: q.get("split") == "gen_dev" and q["group"] == "credit_agreement"),
    ("credit agreements, hold-out", lambda q: q.get("split") == "gen_holdout" and q["group"] == "credit_agreement"),
    ("PDFs, dev", lambda q: q.get("split") == "gen_dev" and q["group"].startswith("pdf")),
    ("PDFs, hold-out", lambda q: q.get("split") == "gen_holdout" and q["group"].startswith("pdf")),
]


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
    """Search every question once; the rank of the first relevant chunk is kept per question."""
    started = time.perf_counter()
    ranks: dict[int, int | None] = {}
    for q in questions:
        hits = search(conn, provider, q["question"], mode, K)
        ranks[q["id"]] = next(
            (i for i, h in enumerate(hits, 1) if is_relevant(q, h.document, h.content)), None
        )
    return {"mode": mode, "ranks": ranks, "ms/query": (time.perf_counter() - started) * 1000 / len(questions)}


def summarise(questions: list[dict], ranks: dict[int, int | None]) -> dict:
    n = len(questions)
    found = [ranks[q["id"]] for q in questions]
    return {
        "hit@1": sum(r == 1 for r in found) / n,
        "hit@5": sum(r is not None and r <= 5 for r in found) / n,
        "hit@10": sum(r is not None for r in found) / n,
        "mrr": sum(1 / r for r in found if r) / n,
    }


def main() -> None:
    logging.getLogger("httpx").setLevel(logging.WARNING)
    questions = load_questions()
    provider = OllamaProvider()
    with connect() as conn:
        empty = [q["id"] for q in questions if gold_count(conn, q) == 0]
        if empty:
            sys.exit(f"Questions with no relevant chunk in the corpus (fix labels): {empty}")
        modes = [m for m in sys.argv[1:] if not m.startswith("--")] or MODES
        results = [evaluate(conn, provider, questions, m) for m in modes]
        gold_sizes = {q["id"]: gold_count(conn, q) for q in questions}

    reveal = "--reveal-holdout" in sys.argv
    lines = []
    for title, pick in SUBSETS:
        if "hold-out" in title and not reveal:
            continue
        subset = [q for q in questions if pick(q)]
        if not subset:
            continue
        lines += [
            f"**{title}**: {len(subset)} questions, top {K} chunks per query\n",
            "| mode | hit@1 | hit@5 | hit@10 | MRR |",
            "|---|---|---|---|---|",
        ]
        for r in results:
            s = summarise(subset, r["ranks"])
            lines.append(
                f"| {r['mode']} | {s['hit@1']:.2f} | {s['hit@5']:.2f} | {s['hit@10']:.2f} |"
                f" {s['mrr']:.3f} |"
            )
        lines.append("")
    lines += [
        "| mode | ms/query |",
        "|---|---|",
        *[f"| {r['mode']} | {r['ms/query']:.0f} |" for r in results],
        "",
        f"Relevant chunks per question (median): {sorted(gold_sizes.values())[len(gold_sizes) // 2]}",
    ]
    report = "\n".join(lines)
    print(report)
    if modes == MODES and reveal:
        (HERE / "results.md").write_text(report + "\n")


if __name__ == "__main__":
    main()
