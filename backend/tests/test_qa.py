from diligence_ai.qa.answer import NOT_FOUND_MESSAGE, answer_question
from diligence_ai.retrieval.search import Hit


class FakeLLM:
    def __init__(self, reply: str) -> None:
        self.reply = reply
        self.calls: list[tuple[str, str]] = []

    def chat(self, system: str, user: str) -> str:
        self.calls.append((system, user))
        return self.reply

    def embed(self, text: str) -> list[float]:
        return [0.0]

    def embed_many(self, texts: list[str]) -> list[list[float]]:
        return [[0.0] for _ in texts]


def hits() -> list[Hit]:
    return [
        Hit(1, "hertz-10k", "Item 1A. Risk Factors", None, "Depreciation of vehicles is volatile."),
        Hit(2, "ford-10k", "Item 7. Management's Discussion and Analysis", 12, "Tariffs raised costs."),
    ]


def test_cited_answer_maps_markers_to_sources() -> None:
    llm = FakeLLM("Hertz is exposed to vehicle depreciation [1].")
    result = answer_question("What is Hertz's exposure?", lambda q: hits(), llm)
    assert result.found and result.grounded
    assert [c.document for c in result.citations] == ["hertz-10k"]
    assert result.citations[0].section == "Item 1A. Risk Factors"


def test_page_is_carried_through_for_pdf_sources() -> None:
    llm = FakeLLM("Tariffs raised costs [2].")
    result = answer_question("tariffs?", lambda q: hits(), llm)
    assert result.citations[0].page == 12


def test_invented_citation_numbers_are_dropped() -> None:
    llm = FakeLLM("Revenue grew [1][7].")
    result = answer_question("revenue?", lambda q: hits(), llm)
    assert [c.index for c in result.citations] == [1]
    assert "[7]" not in result.text


def test_answer_without_valid_citation_is_flagged_ungrounded() -> None:
    llm = FakeLLM("Revenue grew 20 percent.")
    result = answer_question("revenue?", lambda q: hits(), llm)
    assert result.found and not result.grounded and result.citations == []


def test_model_refusal_returns_not_found() -> None:
    result = answer_question("Apple revenue?", lambda q: hits(), FakeLLM("NOT_FOUND"))
    assert not result.found and result.text == NOT_FOUND_MESSAGE


def test_no_retrieved_passages_skips_the_model() -> None:
    llm = FakeLLM("should not be called")
    result = answer_question("anything?", lambda q: [], llm)
    assert not result.found and llm.calls == []


def test_prompt_lists_numbered_sources_and_question() -> None:
    llm = FakeLLM("ok [1]")
    answer_question("What about tariffs?", lambda q: hits(), llm)
    _, user = llm.calls[0]
    assert "[1] (hertz-10k, Item 1A. Risk Factors)" in user
    assert "[2] (ford-10k, Item 7. Management's Discussion and Analysis, page 12)" in user
    assert user.endswith("Question: What about tariffs?")
