"""What gets extracted from a data room, and the shape of each item.

Every item carries a verbatim `quote` and a `source` passage number. The extractor drops items
whose quote does not appear in that passage, so nothing here is unsupported by the documents.
"""

from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel, Field


class _Item(BaseModel):
    summary: str = Field(min_length=10, max_length=600)
    quote: str = Field(min_length=12, max_length=1200)
    source: int = Field(ge=1)


class RevenueConcentration(_Item):
    customer: str | None = None
    percent_of_revenue: float | None = Field(default=None, ge=0, le=100)


class ChangeOfControl(_Item):
    trigger: str
    consequence: str


class Covenant(_Item):
    kind: Literal["financial", "liquidity", "negative", "other"]
    threshold: str | None = None


class KeyRisk(_Item):
    title: str = Field(min_length=3, max_length=160)


@dataclass(frozen=True)
class FieldSpec:
    name: str
    label: str
    model: type[_Item]
    queries: list[str]  # retrieval queries; results are merged
    instruction: str
    shape: str  # JSON example of one item, shown to the model
    max_items: int
    trigger: str | None = None  # regex for exact phrasing that should always be considered
    evidence: str | None = None  # regex the quote must contain, or the item is low confidence
    # Wording of a financing agreement for the same fact ("“Change of Control” means ...",
    # "Section 7.08 Financial Covenants."). Matches come first; filings have none.
    contract_trigger: str | None = None


FIELDS: dict[str, FieldSpec] = {
    spec.name: spec
    for spec in [
        FieldSpec(
            name="revenue_concentration",
            label="Revenue concentration",
            model=RevenueConcentration,
            queries=[
                "percent of revenue from largest customer",
                "customers accounted for percent of total revenues",
                "dependence on a single customer or U.S. government contracts",
            ],
            instruction=(
                "Report only a specific customer or customer group together with its share of "
                "revenue. Do not report statements that no concentration exists, and do not "
                "report geographic splits unless they name a customer group."
            ),
            shape='{"summary": "...", "customer": "name or group", "percent_of_revenue": 35, '
            '"source": 1, "quote": "exact words copied from the source"}',
            max_items=3,
            trigger=r"\d{1,2}(\.\d+)?\s?%\s+of\s+(our\s+|total\s+|its\s+|consolidated\s+|net\s+)*(revenues?|sales)",
            evidence=r"\d{1,2}(\.\d+)?\s?%",
        ),
        FieldSpec(
            name="change_of_control",
            label="Change of control",
            model=ChangeOfControl,
            queries=[
                "change of control",
                "fundamental change repurchase at holders' option",
                "change in control acceleration or termination",
            ],
            instruction=(
                "Report provisions where a change of control or change in control triggers a "
                "right, payment, acceleration, repurchase or other consequence."
            ),
            shape='{"summary": "...", "trigger": "what counts as the change", '
            '"consequence": "what happens", "source": 1, "quote": "exact words"}',
            max_items=4,
            trigger=r"change (of|in) control|fundamental change",
            evidence=r"change (of|in) control|fundamental change",
            contract_trigger=(
                r"change (of|in) control\s*[”\"]\s+(means|shall (be deemed|mean)|will be deemed)"
                r"|change (of|in) control\s*\.\s*there occurs"
            ),
        ),
        FieldSpec(
            name="covenants",
            label="Covenants",
            model=Covenant,
            queries=[
                "financial covenant maintain minimum liquidity",
                "covenants limit debt, liens and sale and leaseback",
                "leverage ratio or coverage ratio covenant credit agreement",
            ],
            instruction=(
                "Report debt covenants: financial ratios, minimum liquidity requirements and "
                "restrictions on debt, liens or other actions. Include the threshold when stated. "
                "Do not report representations, compliance-with-laws, sanctions or anti-corruption "
                "undertakings, or reporting duties."
            ),
            shape='{"summary": "...", "kind": "financial|liquidity|negative|other", '
            '"threshold": "$4 billion or null", "source": 1, "quote": "exact words"}',
            max_items=5,
            trigger=r"covenants?",
            evidence=r"covenant|limitation on|restrict|shall not|may not|must maintain|minimum|not exceed|ratio",
            contract_trigger=(
                r"financial covenants?\s*\.|permit the consolidated [a-z ]*ratio"
                r"|section \d+\.\d+ (limitations? on )?(liens|indebtedness|restricted payments)\s*\."
            ),
        ),
        FieldSpec(
            name="key_risks",
            label="Key risks",
            model=KeyRisk,
            queries=[
                "risks related to supply chain, suppliers and production",
                "regulatory, legal and litigation risks",
                "risks related to indebtedness, liquidity and credit ratings",
                "labor relations, strikes and workforce risks",
                "cybersecurity and information technology risks",
                "demand, competition, economic conditions and tariffs risks",
                "factors that could cause actual results to differ materially from expectations",
            ],
            instruction=(
                "Report the most significant business risks the company itself describes, "
                "covering DIFFERENT areas (for example operations, finance, legal, labor, "
                "technology, market), each as a short specific title plus a one-sentence "
                "summary. Avoid vague titles such as 'Market Conditions'."
            ),
            shape='{"title": "short risk title", "summary": "...", "source": 1, '
            '"quote": "exact words"}',
            max_items=5,
        ),
    ]
}
