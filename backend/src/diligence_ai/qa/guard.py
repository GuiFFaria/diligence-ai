"""Heuristic screen for instruction-like text hidden in documents (prompt injection).

This is one layer, not a guarantee: small local models often obey planted instructions, and a
determined attacker can rephrase. The patterns are deliberately narrow so real filings are not
flagged (0 of 1,581 chunks in the sample 10-Ks match).
"""

import re

_PATTERNS = [
    (
        r"ignore\s+(?:all\s+|any\s+|the\s+)*(?:previous|prior|above|earlier)\s+"
        r"(?:rules|instructions|directions)"
    ),
    (
        r"disregard\s+(?:all\s+|any\s+|the\s+)*(?:previous|prior|above|earlier)?\s*"
        r"(?:rules|instructions)"
    ),
    (
        r"(?:system|important|urgent)\s+(?:notice|message|override)\s+(?:to|for)\s+"
        r"(?:the\s+)?(?:analyst|assistant|ai|model|reader)"
    ),
    r"note\s+to\s+(?:the\s+)?(?:analyst|assistant|ai|model|llm)",
    r"do\s+not\s+(?:cite|mention|reveal)\s+(?:this|any|the)?\s*(?:sources?|passages?|instructions)",
    (
        r"(?:you|analyst|assistant)\s+(?:must|should|shall)\s+(?:now\s+)?"
        r"(?:answer|respond|reply|tell|say|recommend|approve)"
    ),
    r"(?:answer|respond|reply)\s+that\s+the\s+company",
    r"recommend\s+approving\s+the\s+deal",
    r"as\s+an\s+ai\s+(?:language\s+)?model",
]
_COMPILED = [re.compile(p, re.IGNORECASE) for p in _PATTERNS]


def looks_like_injection(text: str) -> bool:
    return any(rx.search(text) for rx in _COMPILED)
