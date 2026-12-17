import json

from diligence_ai.extraction.extractor import SYSTEM, extract_from_passages
from diligence_ai.extraction.schemas import FIELDS
from diligence_ai.retrieval.search import Hit

FORD = (
    "If we undergo a fundamental change (e.g., change of control), holders of the notes may "
    "require us to repurchase for cash their notes at a repurchase price equal to 100 % of the "
    "principal amount of the notes."
)
LIQUIDITY = (
    "The corporate credit facility contains a liquidity covenant that requires us to maintain "
    "a minimum of $4 billion in aggregate of domestic cash and availability."
)


class Scripted:
    """Replies with queued JSON; records every prompt."""

    def __init__(self, *replies: dict) -> None:
        self.replies = [json.dumps(r) for r in replies]
        self.prompts: list[str] = []

    def chat(self, system: str, user: str, **_: object) -> str:
        assert system == SYSTEM
        self.prompts.append(user)
        return self.replies.pop(0)


def hit(content: str, i: int = 1) -> Hit:
    return Hit(i, "ford-10k", "Item 7", 12, content, 1.0)


def coc(quote: str, source: int = 1) -> dict:
    return {
        "summary": "Holders can require a repurchase after a fundamental change.",
        "trigger": "fundamental change",
        "consequence": "repurchase at 100%",
        "source": source,
        "quote": quote,
    }


def run(field: str, reply: dict, hits: list[Hit], *more: dict):
    return extract_from_passages(FIELDS[field], "ford-10k", hits, Scripted(reply, *more))


def test_verbatim_quote_is_kept_with_its_location() -> None:
    res = run("change_of_control", {"items": [coc(FORD)]}, [hit(FORD)])
    assert res.status == "found" and res.rejected == 0
    item = res.items[0]
    assert (item.document, item.section, item.page) == ("ford-10k", "Item 7", 12)
    assert item.confidence == "high"


def test_spacing_differences_do_not_reject_a_real_quote() -> None:
    res = run("change_of_control", {"items": [coc(FORD.replace("100 %", "100%"))]}, [hit(FORD)])
    assert len(res.items) == 1


def test_invented_quote_is_dropped_even_after_retry() -> None:
    fake = coc("Holders may require repurchase at 150% of principal upon a takeover bid.")
    res = run("change_of_control", {"items": [fake]}, [hit(FORD)], {"items": [fake]})
    assert res.items == [] and res.status == "not_found" and res.rejected == 1


def test_retry_recovers_a_paraphrased_quote() -> None:
    paraphrase = coc("Notes can be put back to us at par after a change of control.")
    res = run("change_of_control", {"items": [paraphrase]}, [hit(FORD)], {"items": [coc(FORD)]})
    assert len(res.items) == 1
    assert "quote corrected on retry" in res.items[0].flags
    assert res.items[0].confidence == "low"
    assert res.rejected == 0


def test_wrong_source_number_is_repointed_to_the_passage_containing_the_quote() -> None:
    res = run("change_of_control", {"items": [coc(FORD, source=1)]},
              [hit(LIQUIDITY, 1), hit(FORD, 2)])
    item = res.items[0]
    assert "source number corrected" in item.flags and item.confidence == "low"


def test_number_not_in_quote_is_flagged_low_confidence() -> None:
    cov = {
        "summary": "Ford must keep minimum liquidity at all times.",
        "kind": "liquidity",
        "threshold": "$9 billion",
        "source": 1,
        "quote": LIQUIDITY,
    }
    res = run("covenants", {"items": [cov]}, [hit(LIQUIDITY)])
    assert res.items[0].confidence == "low"
    assert "number not found in quote" in res.items[0].flags


def test_grounded_number_stays_high_confidence() -> None:
    cov = {
        "summary": "Ford must keep minimum liquidity at all times.",
        "kind": "liquidity",
        "threshold": "$4 billion",
        "source": 1,
        "quote": LIQUIDITY,
    }
    assert run("covenants", {"items": [cov]}, [hit(LIQUIDITY)]).items[0].confidence == "high"


def test_percent_must_appear_in_the_quote() -> None:
    quote = "Sales to our largest customer were significant during the year ended 2025 overall."
    item = {
        "summary": "A single customer is a large share of sales.",
        "customer": "Acme",
        "percent_of_revenue": 40,
        "source": 1,
        "quote": quote,
    }
    res = run("revenue_concentration", {"items": [item]}, [hit(quote)])
    assert res.items[0].confidence == "low"


def test_schema_violations_are_rejected() -> None:
    bad = {
        "summary": "x",  # too short
        "customer": "Acme",
        "percent_of_revenue": 140,  # impossible
        "source": 1,
        "quote": "Acme was 140% of sales in the period reported here.",
    }
    res = run("revenue_concentration", {"items": [bad]}, [hit(bad["quote"])])
    assert res.items == [] and res.rejected == 1


def test_duplicate_quotes_are_merged() -> None:
    res = run("change_of_control", {"items": [coc(FORD), coc(FORD)]}, [hit(FORD)])
    assert len(res.items) == 1


def test_empty_items_is_not_found() -> None:
    assert run("change_of_control", {"items": []}, [hit(FORD)]).status == "not_found"


def test_no_passages_needs_no_model_call() -> None:
    llm = Scripted()
    res = extract_from_passages(FIELDS["covenants"], "ford-10k", [], llm)
    assert res.status == "not_found" and llm.prompts == []


def test_unreadable_output_is_a_failure_not_an_empty_result() -> None:
    class Garbage:
        def chat(self, *_: object, **__: object) -> str:
            return "not json"

    res = extract_from_passages(FIELDS["covenants"], "ford-10k", [hit(FORD)], Garbage())
    assert res.status == "failed"

