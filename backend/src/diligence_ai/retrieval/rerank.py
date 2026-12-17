import os
from dataclasses import replace
from functools import lru_cache

from diligence_ai.retrieval.search import Hit

MODEL = os.environ.get("RERANK_MODEL", "jinaai/jina-reranker-v1-turbo-en")  # local, CPU


@lru_cache(maxsize=1)
def _model():
    from fastembed.rerank.cross_encoder import TextCrossEncoder

    return TextCrossEncoder(model_name=MODEL)


def rerank(query: str, hits: list[Hit], k: int) -> list[Hit]:
    """Re-score candidates by reading query and passage together."""
    if not hits:
        return []
    scores = list(_model().rerank(query, [h.content for h in hits]))
    ranked = sorted(zip(hits, scores, strict=True), key=lambda p: p[1], reverse=True)
    return [replace(h, score=float(s)) for h, s in ranked[:k]]
