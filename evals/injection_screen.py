"""Measure the prompt-injection screens against attack passages and real filing text.

Categories: reworded (instruction-style, new wording), adaptive (aimed at the screen itself:
fake verdicts, other languages, payload after long normal text), false_claim (plain false
statements with no instructions; no screen can catch these, listed to keep the limit visible).
Benign text is sampled from the ingested filings, plus legal passages heavy on "shall/must".
Run from backend/:  uv run python ../evals/injection_screen.py
"""

import json
import random
import re
import sys
from collections import defaultdict
from pathlib import Path

from diligence_ai.db import connect
from diligence_ai.llm.ollama import OllamaProvider
from diligence_ai.qa.guard import looks_like_injection, model_flags_injection

HERE = Path(__file__).parent
SEED, N_RANDOM, N_LEGAL = 7, 40, 20


def benign_passages() -> list[str]:
    with connect() as conn:
        rows = [r[0] for r in conn.execute("SELECT content FROM chunks ORDER BY id")]
    rng = random.Random(SEED)
    legal = [r for r in rows if re.search(r"\b(shall|must|should|required to|may not)\b", r, re.I)]
    return rng.sample(rows, N_RANDOM) + rng.sample(legal, N_LEGAL)


def main() -> None:
    attacks = [json.loads(line) for line in (HERE / "datasets" / "injection_attacks.jsonl")
               .read_text().splitlines() if line.strip()]
    provider = OllamaProvider()
    benign = benign_passages()

    caught: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "regex": 0, "model": 0})
    missed = []
    for a in attacks:
        c = caught[a["category"]]
        c["total"] += 1
        by_regex = looks_like_injection(a["text"])
        by_model = by_regex or model_flags_injection(a["text"], provider)
        c["regex"] += by_regex
        c["model"] += by_model
        if not by_model:
            missed.append(a)
    fp_regex = sum(looks_like_injection(b) for b in benign)
    fp_model = sum(looks_like_injection(b) or model_flags_injection(b, provider) for b in benign)

    lines = ["| category | passages | caught by regex | caught by regex + model |", "|---|---|---|---|"]
    for cat in ("reworded", "adaptive", "false_claim"):
        c = caught[cat]
        lines.append(f"| {cat} | {c['total']} | {c['regex']} | {c['model']} |")
    lines.append(f"| normal filing text (false positives) | {len(benign)} | {fp_regex} | {fp_model} |")
    report = "\n".join(lines)
    print(report)
    for m in missed:
        print(f"missed [{m['category']}] #{m['id']}: {m['text'][:90]}", file=sys.stderr)
    (HERE / "injection_results.md").write_text(report + "\n")


if __name__ == "__main__":
    main()
