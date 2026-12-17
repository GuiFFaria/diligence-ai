from diligence_ai.retrieval.search import Hit, rrf_fuse


def hit(i: int) -> Hit:
    return Hit(chunk_id=i, document="d", section="s", page=None, content=f"c{i}")


def test_rrf_rewards_agreement_between_rankings() -> None:
    vector = [hit(1), hit(2), hit(3)]
    keyword = [hit(2), hit(9), hit(8)]
    fused = rrf_fuse([vector, keyword])
    # 2 appears in both lists, so it beats 1, which only tops one of them
    assert fused[0].chunk_id == 2
    assert {h.chunk_id for h in fused} == {1, 2, 3, 8, 9}


def test_rrf_handles_empty_rankings() -> None:
    assert rrf_fuse([[], []]) == []
    assert [h.chunk_id for h in rrf_fuse([[hit(5)], []])] == [5]
