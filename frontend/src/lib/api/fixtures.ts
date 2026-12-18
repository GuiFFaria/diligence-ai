import type { AskResponse, Citation } from "./types";

const hertzRisk: Citation = {
  index: 1,
  document: "hertz-10k",
  section: "Item 1A. Risk Factors",
  page: null,
  snippet:
    "Our results of operations are affected by the depreciation of our revenue earning vehicles. If the market value of our fleet declines more than we expected when we set our depreciation rates, we may be required to record additional depreciation expense or losses on disposition.",
};

const hertzMdna: Citation = {
  index: 2,
  document: "hertz-10k",
  section: "Item 7. Management's Discussion and Analysis",
  page: 54,
  snippet:
    "Depreciation of revenue earning vehicles and lease charges, net, was $2.4 billion for the year, reflecting higher per-unit fleet costs and softer used vehicle values compared with the prior year.",
};

export const foundFixture: AskResponse = {
  text: "Hertz is exposed to depreciation of its fleet: if used-vehicle values fall faster than the rates assumed when vehicles are bought, it must book extra depreciation or losses on disposal [1]. This showed up in the most recent year, where net depreciation of revenue earning vehicles reached $2.4 billion on higher per-unit costs and softer resale values [2].",
  found: true,
  citations: [hertzRisk, hertzMdna],
  warnings: [],
  conflicts: [],
};

export const notFoundFixture: AskResponse = {
  text: "I could not find this in the provided documents.",
  found: false,
  citations: [],
  warnings: [],
  conflicts: [],
};

const deckClaim: Citation = {
  index: 1,
  document: "seller-deck",
  section: "Slide 12. Capital structure",
  page: 12,
  snippet:
    "Capital structure: the business is debt-free, with no outstanding borrowings and a net cash position at year end, giving the buyer full flexibility on financing.",
};

const auditedClaim: Citation = {
  index: 2,
  document: "audited-financials",
  section: "Note 7. Borrowings",
  page: 41,
  snippet:
    "At 31 December the Company had drawn on its facilities. Term loans totaled $40 million, repayable in quarterly instalments through 2029 and secured over substantially all assets.",
};

export const conflictFixture: AskResponse = {
  text: "The seller deck presents the company as debt-free [1], but the audited accounts disclose $40 million of secured term loans repayable through 2029 [2]. Treat the debt position as unresolved until the two are reconciled.",
  found: true,
  citations: [deckClaim, auditedClaim],
  warnings: [
    "1 conflict(s) found between retrieved passages. Review them before relying on this answer.",
  ],
  conflicts: [
    {
      fact: "outstanding debt",
      summary:
        "The seller deck says there is no debt while the audited note reports $40 million of term loans.",
      claims: [
        { source: deckClaim, quote: "no outstanding borrowings and a net cash position" },
        { source: auditedClaim, quote: "Term loans totaled $40 million" },
      ],
    },
  ],
};

export const errorDetail = "LLM backend unavailable";
