import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("eval_run", ROOT / "evals" / "run.py")
eval_run = importlib.util.module_from_spec(spec)
spec.loader.exec_module(eval_run)

QUESTIONS = eval_run.load_questions()
MANIFEST = json.loads((ROOT / "data" / "manifest.json").read_text())["documents"]
KNOWN_DOCUMENTS = {Path(d["name"]).stem for d in MANIFEST} | {"ford-10k", "hertz-10k", "boeing-10k"}
GOLD = [
    json.loads(line)
    for line in (ROOT / "evals" / "datasets" / "extraction_gold.jsonl").read_text().splitlines()
    if line.strip()
]


def test_question_file_is_well_formed() -> None:
    assert len({q["id"] for q in QUESTIONS}) == len(QUESTIONS)
    for q in QUESTIONS:
        assert q["question"].endswith("?") and q["document"] in KNOWN_DOCUMENTS
        assert q["must_match"], f"question {q['id']} has no labels"
        for pattern in q["must_match"] + q.get("exclude", []):
            re.compile(pattern)  # every regex must compile


def test_table_of_contents_is_never_relevant() -> None:
    toc = "\n".join(f"Item {i} | Section name | {i * 3}" for i in range(1, 9))
    q = {"document": "ford-10k", "must_match": ["Section name"]}
    assert eval_run.looks_like_toc(toc)
    assert not eval_run.is_relevant(q, "ford-10k", toc)


def test_relevance_requires_document_all_patterns_and_no_excluded_text() -> None:
    q = {"document": "ford-10k", "must_match": ["tariff", "cost"], "exclude": [r"\bmeans\b"]}
    ok = "Tariffs increased our cost of materials."
    assert eval_run.is_relevant(q, "ford-10k", ok)
    assert not eval_run.is_relevant(q, "hertz-10k", ok)  # wrong filing
    assert not eval_run.is_relevant(q, "ford-10k", "Tariffs are duties.")  # missing pattern
    assert not eval_run.is_relevant(q, "ford-10k", ok + " 'cost' means price.")  # excluded


def test_question_files_hold_no_secrets_or_paths() -> None:
    text = (ROOT / "evals" / "datasets" / "questions.jsonl").read_text()
    assert "@" not in text and "/Users/" not in text
    assert all(json.loads(line) for line in text.splitlines())


def test_generalisation_questions_have_a_split_and_group() -> None:
    for q in QUESTIONS:
        if not q["document"].endswith("-10k"):
            assert q["split"] in {"gen_dev", "gen_holdout"}
            assert q["group"] in {"credit_agreement", "pdf_annual_report", "pdf_presentation"}


def test_gold_cases_are_well_formed_and_split_by_document() -> None:
    docs_by_split: dict[str, set[str]] = {}
    for g in GOLD:
        assert g["document"] in KNOWN_DOCUMENTS and g["expect"] in {"found", "not_found"}
        docs_by_split.setdefault(g["split"], set()).add(g["document"])
        patterns = g.get("must_find", []) + g.get("item_patterns", []) + g.get("topics", [])
        for pattern in patterns:
            re.compile(pattern)
        if g["split"].startswith("gen_"):
            assert g["basis"], "every generalisation label cites the clause it was read from"
        if g["expect"] == "found" and g["field"] != "key_risks":
            assert g["must_find"] and g["item_patterns"]
    # A document never straddles dev and hold-out, or tuning on dev would leak into hold-out.
    assert not docs_by_split["gen_dev"] & docs_by_split["gen_holdout"]
    assert sum(g["split"].startswith("gen_") for g in GOLD) >= 20


def test_gold_and_questions_hold_no_email_or_user_path() -> None:
    text = (ROOT / "evals" / "datasets" / "extraction_gold.jsonl").read_text()
    assert "@" not in text and "/Users/" not in text
