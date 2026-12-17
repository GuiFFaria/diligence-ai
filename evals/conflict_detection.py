"""Measure conflict detection on planted contradictions, hard negatives and real passages.

Splits: `dev` cases were used to tune the prompt. `test` was seen once before tuning, so it is
no longer a clean measure. `holdout` was written after tuning and never used to change anything.
Real-passage check: the top retrieved passages for the retrieval-eval questions come from
different filings and topics and should not be flagged, so any flag there is a candidate
false alarm to read by hand.
Run from backend/:  uv run python ../evals/conflict_detection.py [--no-real] [--only=holdout]
"""

import json
import sys
from pathlib import Path

from diligence_ai.db import connect
from diligence_ai.llm.ollama import OllamaProvider
from diligence_ai.qa.conflicts import detect_conflicts
from diligence_ai.retrieval.search import Hit, search

HERE = Path(__file__).parent


def load_cases() -> list[dict]:
    lines = (HERE / "datasets" / "conflict_cases.jsonl").read_text().splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def to_hits(case: dict) -> list[Hit]:
    return [
        Hit(i, p["document"], p["section"], None, p["text"])
        for i, p in enumerate(case["passages"], start=1)
    ]


def main() -> None:
    provider = OllamaProvider()
    rows: dict[str, list] = {"dev": [], "test": [], "holdout": []}
    failed = 0
    only = next((a.split("=")[1] for a in sys.argv if a.startswith("--only=")), None)
    for case in load_cases():
        if only and case["split"] != only:
            continue
        result = detect_conflicts(case["question"], to_hits(case), provider)
        if result is None:
            failed += 1
            result = []
        flagged = bool(result)
        want = case["kind"] == "conflict"
        rows[case["split"]].append((case, flagged, want))

    def summarize(split: str) -> tuple[int, int, int, int]:
        r = rows[split]
        pos = [x for x in r if x[2]]
        neg = [x for x in r if not x[2]]
        return (sum(f for _, f, _ in pos), len(pos), sum(f for _, f, _ in neg), len(neg))

    lines = ["| split | conflicts caught | false alarms on consistent pairs |", "|---|---|---|"]
    for split in ("dev", "test", "holdout"):
        if only and split != only:
            continue
        tp, p, fp, n = summarize(split)
        lines.append(f"| {split} | {tp}/{p} | {fp}/{n} |")
    for split in ("test", "holdout"):
        for case, flagged, want in rows[split]:
            if flagged != want:
                kind = "MISSED" if want else "FALSE ALARM"
                print(f"{kind} {split} [{case['note']}]", file=sys.stderr)

    real_flags: list[str] = []
    n_real = 0
    if "--no-real" not in sys.argv:
        questions = [
            json.loads(line)
            for line in (HERE / "datasets" / "questions.jsonl").read_text().splitlines()
            if line.strip()
        ]
        with connect() as conn:
            for q in questions[:18]:
                hits = search(conn, provider, q["question"], "hybrid", 6)
                result = detect_conflicts(q["question"], hits, provider)
                n_real += 1
                if result:
                    real_flags.append(f"#{q['id']} {q['question']} -> {result[0].fact}: {result[0].summary}")
        lines.append(f"| real retrieved sets | n/a | {len(real_flags)}/{n_real} flagged (read by hand) |")
    report = "\n".join(lines)
    print(report)
    for f in real_flags:
        print("  flagged:", f, file=sys.stderr)
    if failed:
        print(f"{failed} cases returned unparseable output", file=sys.stderr)
    (HERE / "conflict_results.md").write_text(report + "\n")


if __name__ == "__main__":
    main()
