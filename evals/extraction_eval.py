"""Score structured extraction against facts checked by hand in the filings.

Per field: did it say found / not found correctly, did it recover the key fact (recall), what
share of its items are correct (precision), and does "high" confidence really mean more
accurate than "low". Key risks are scored by topic coverage because many risks are valid.
Boeing is the dev filing used while tuning; Ford and Hertz are the held-out test.

Run from backend/:  uv run python ../evals/extraction_eval.py [--split=dev|test] [--no-screen]
"""

import json
import re
import sys
from pathlib import Path

from diligence_ai.db import connect
from diligence_ai.extraction.extractor import FieldResult, extract_field
from diligence_ai.llm.ollama import OllamaProvider

HERE = Path(__file__).parent


def text_of(item) -> str:
    return f"{item.quote} {' '.join(str(v) for v in item.data.values() if v is not None)}"


def matches_all(patterns: list[str], text: str) -> bool:
    return all(re.search(p, text, re.IGNORECASE) for p in patterns)


def score(gold: dict, result: FieldResult) -> dict:
    out = {"status_ok": (result.status == "found") == (gold["expect"] == "found")}
    items = result.items
    if gold["field"] == "key_risks":
        covered = sum(
            any(re.search(t, text_of(i), re.IGNORECASE) for i in items) for t in gold["topics"]
        )
        out["topics"] = f"{covered}/{len(gold['topics'])}"
        out["recall_ok"] = covered >= gold["min_topics"]
        return out
    if gold["expect"] == "found":
        out["recall_ok"] = any(matches_all(gold["must_find"], text_of(i)) for i in items)
        correct = [
            any(re.search(p, text_of(i), re.IGNORECASE) for p in gold["item_patterns"])
            for i in items
        ]
        out["items"] = [(i.confidence, c) for i, c in zip(items, correct, strict=True)]
    else:
        out["false_items"] = len(items)
    return out


def main() -> None:
    args = sys.argv[1:]
    split = next((a.split("=")[1] for a in args if a.startswith("--split=")), None)
    screen = "--no-screen" not in args
    golds = [json.loads(line) for line in (HERE / "datasets" / "extraction_gold.jsonl")
             .read_text().splitlines() if line.strip()]
    provider = OllamaProvider()
    rows = []
    with connect() as conn:
        for g in golds:
            if split and g["split"] != split:
                continue
            result = extract_field(conn, provider, g["document"], g["field"],
                                   screen_with_model=screen)
            s = score(g, result)
            rows.append((g, result, s))
            print(f"{g['split']:4} {g['document']:11} {g['field']:22} status_ok={s['status_ok']} "
                  f"recall_ok={s.get('recall_ok', '-')} items={len(result.items)} "
                  f"rejected={result.rejected} {s.get('topics', '')}", flush=True)

    lines = ["| split | status correct | key fact found | rejected (invented) quotes |",
             "|---|---|---|---|"]
    for sp in ("dev", "test"):
        r = [x for x in rows if x[0]["split"] == sp]
        if not r:
            continue
        status = sum(x[2]["status_ok"] for x in r)
        exp = [x for x in r if "recall_ok" in x[2]]
        rec = sum(x[2]["recall_ok"] for x in exp)
        rej = sum(x[1].rejected for x in r)
        kept = sum(len(x[1].items) for x in r)
        lines.append(f"| {sp} | {status}/{len(r)} | {rec}/{len(exp)} | {rej} of {rej + kept} |")
    by_conf = {"high": [0, 0], "low": [0, 0]}
    false_items = 0
    for _, _, s in rows:
        for conf, ok in s.get("items", []):
            by_conf[conf][0] += ok
            by_conf[conf][1] += 1
        false_items += s.get("false_items", 0)
    lines += ["", "| confidence | correct items |", "|---|---|"]
    for conf, (ok, n) in by_conf.items():
        lines.append(f"| {conf} | {ok}/{n} |")
    lines.append(f"\nItems reported where nothing should be found: {false_items}")
    report = "\n".join(lines)
    print("\n" + report)
    if not split:
        (HERE / "extraction_results.md").write_text(report + "\n")


if __name__ == "__main__":
    main()
