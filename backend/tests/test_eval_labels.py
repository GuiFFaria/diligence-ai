import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("eval_run", ROOT / "evals" / "run.py")
eval_run = importlib.util.module_from_spec(spec)
spec.loader.exec_module(eval_run)

QUESTIONS = eval_run.load_questions()


def test_question_file_is_well_formed() -> None:
    assert len({q["id"] for q in QUESTIONS}) == len(QUESTIONS)
    for q in QUESTIONS:
        assert q["question"].endswith("?") and q["document"].endswith("-10k")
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
