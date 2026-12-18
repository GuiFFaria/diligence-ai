import type { DocumentInfo, Extraction, ExtractedItem, FieldInfo } from "./extraction-types";

/** Synthetic data. Quotes are invented for the demo and are not from any real filing. */

export const fieldFixtures: FieldInfo[] = [
  { name: "revenue_concentration", label: "Revenue concentration" },
  { name: "change_of_control", label: "Change of control" },
  { name: "covenants", label: "Covenants" },
  { name: "key_risks", label: "Key risks" },
];

export const documentFixtures: DocumentInfo[] = [
  { id: 1, name: "ford-10k", kind: "htm", status: "ready", error: null, ingested_at: "2026-12-10T09:12:00Z", chunks: 412 },
  { id: 2, name: "hertz-10k", kind: "htm", status: "ready", error: null, ingested_at: "2026-12-10T09:20:00Z", chunks: 388 },
  { id: 3, name: "boeing-10k", kind: "htm", status: "ready", error: null, ingested_at: "2026-12-10T09:31:00Z", chunks: 540 },
  // Ready but never extracted: shows the "no extraction yet" empty state.
  { id: 4, name: "northwind-cim", kind: "pdf", status: "ready", error: null, ingested_at: "2026-12-16T14:02:00Z", chunks: 96 },
  // Not ready: hidden from the picker.
  { id: 5, name: "acme-credit-agreement", kind: "pdf", status: "processing", error: null, ingested_at: "2026-12-17T08:00:00Z", chunks: 0 },
  { id: 6, name: "scanned-appendix", kind: "pdf", status: "failed", error: "No text could be read from this file", ingested_at: "2026-12-17T08:05:00Z", chunks: 0 },
];

/** Name of the document with no extraction yet, used by tests and the README. */
export const EMPTY_DOCUMENT = "northwind-cim";
/** Id of the result whose first review answers 409 (it was "re-extracted" meanwhile). */
export const STALE_FIXTURE_ID = 7;

const item = (over: Partial<ExtractedItem> & Pick<ExtractedItem, "data" | "quote" | "document" | "section">): ExtractedItem => ({
  page: null,
  confidence: "high",
  flags: [],
  ...over,
});

const FORD = "ford-10k";
const HERTZ = "hertz-10k";
const BOEING = "boeing-10k";

export const extractionFixtures: Extraction[] = [
  // ---- Ford ----------------------------------------------------------------
  {
    id: 1, document: FORD, field: "revenue_concentration", status: "failed",
    review_status: "needs_review", review_note: null, review_history: [],
    extracted_at: "2026-12-17T19:00:03.101000Z", rejected: 0,
    warnings: ["Unreadable model output."], items: [],
  },
  {
    id: 2, document: FORD, field: "change_of_control", status: "found",
    review_status: "auto_accepted", review_note: null, review_history: [],
    extracted_at: "2026-12-17T19:00:41.220000Z", rejected: 0, warnings: [],
    items: [
      item({
        data: {
          summary: "Credit facility lenders can demand repayment on a change of control",
          trigger: "any person or group acquires more than 50% of the voting power",
          consequence: "an event of default, allowing lenders to accelerate the outstanding loans",
        },
        quote: "A Change of Control occurs if any person or group acquires beneficial ownership of more than 50% of the voting power of the Company, which constitutes an Event of Default under the Credit Agreement.",
        document: FORD, section: "Item 7. Liquidity and Capital Resources", page: 62,
      }),
    ],
  },
  {
    id: 3, document: FORD, field: "covenants", status: "found",
    review_status: "needs_review", review_note: null, review_history: [],
    extracted_at: "2026-12-17T19:01:12.540000Z", rejected: 1,
    warnings: [],
    items: [
      item({
        data: { summary: "Minimum liquidity requirement", kind: "liquidity", threshold: "$4.0 billion" },
        quote: "The Credit Agreement requires the Company to maintain aggregate liquidity of at least $4.0 billion at all times.",
        document: FORD, section: "Note 18. Debt and Commitments", page: 118,
      }),
      item({
        data: { summary: "Leverage ratio cap on the finance subsidiary", kind: "financial", threshold: "4.5x" },
        quote: "Ford Credit must maintain a ratio of debt to equity of not more than 11.5 to 1 under its support agreement.",
        document: FORD, section: "Note 18. Debt and Commitments", page: 119,
        confidence: "low", flags: ["number not found in quote"],
      }),
      item({
        data: { summary: "Restriction on additional liens", kind: "negative" },
        quote: "Liens.",
        document: FORD, section: "Note 18. Debt and Commitments", page: 119,
        confidence: "low", flags: ["short quote", "quote lacks the key term"],
      }),
    ],
  },
  {
    id: 4, document: FORD, field: "key_risks", status: "found",
    review_status: "auto_accepted", review_note: null, review_history: [],
    extracted_at: "2026-12-17T19:01:58.870000Z", rejected: 2, warnings: [],
    items: [
      item({
        data: { title: "Semiconductor supply", summary: "Shortages of chips can halt vehicle production lines." },
        quote: "Our production has been, and may continue to be, disrupted by shortages of semiconductors and other components from a limited number of suppliers.",
        document: FORD, section: "Item 1A. Risk Factors", page: 21,
      }),
      item({
        data: { title: "Warranty and recall costs", summary: "Recalls can be large and unpredictable." },
        quote: "We may incur substantial costs for warranty claims and safety recalls, which could materially affect our results.",
        document: FORD, section: "Item 1A. Risk Factors", page: 24,
      }),
      item({
        data: { title: "Union labour agreements", summary: "Labour disruptions could stop production.", severity: "high" },
        quote: "A work stoppage at our facilities or those of our suppliers could disrupt production and adversely affect our business.",
        document: FORD, section: "Item 1A. Risk Factors", page: 27,
      }),
    ],
  },
  // ---- Hertz ---------------------------------------------------------------
  {
    id: 5, document: HERTZ, field: "revenue_concentration", status: "not_found",
    review_status: "auto_accepted", review_note: null, review_history: [],
    extracted_at: "2026-12-17T19:10:00.000000Z", rejected: 0, warnings: [], items: [],
  },
  {
    id: 6, document: HERTZ, field: "change_of_control", status: "found",
    review_status: "needs_review", review_note: null, review_history: [],
    extracted_at: "2026-12-17T19:10:44.310000Z", rejected: 0, warnings: [],
    items: [
      item({
        data: {
          summary: "Noteholders may require repurchase after a change of control",
          trigger: "a Change of Control Triggering Event",
          consequence: "the issuer must offer to repurchase the notes at 101% of principal",
        },
        quote: "Upon a Change of Control Triggering Event, each holder may require us to repurchase its notes at a price equal to 101% of the principal amount.",
        document: HERTZ, section: "Note 9. Debt", page: 94,
      }),
      item({
        data: { summary: "Vehicle financing facilities include change of control events", trigger: "a change in ownership" },
        quote: "The Company's vehicle financing facilities contain customary events of default.",
        document: HERTZ, section: "Note 9. Debt", page: 96,
        confidence: "low", flags: ["quote lacks the key term"],
      }),
    ],
  },
  {
    // First review attempt answers 409: the result was "re-extracted" in the meantime.
    id: STALE_FIXTURE_ID, document: HERTZ, field: "covenants", status: "found",
    review_status: "needs_review", review_note: null, review_history: [],
    extracted_at: "2026-12-17T19:11:20.470000Z", rejected: 0, warnings: [],
    items: [
      item({
        data: { summary: "Fixed charge coverage ratio", kind: "financial", threshold: "1.0x" },
        quote: "Availability under the ABS facility below 10% triggers a minimum fixed charge coverage ratio of 1.0 to 1.0.",
        document: HERTZ, section: "Note 9. Debt", page: 97,
        confidence: "low", flags: ["quote corrected on retry"],
      }),
      item({
        data: { summary: "Borrowing base advance rates", kind: "other" },
        quote: "Advance rates are subject to the borrowing base and may be reduced if the market value of eligible vehicles declines.",
        document: HERTZ, section: "Note 9. Debt", page: 97,
      }),
    ],
  },
  {
    id: 8, document: HERTZ, field: "key_risks", status: "found",
    review_status: "needs_review", review_note: null,
    review_history: [
      {
        review_status: "accepted",
        review_note: "Checked against page 14, matches.",
        extracted_at: "2026-12-12T10:00:00.000000Z",
        superseded_at: "2026-12-17T19:12:00.000000Z",
      },
    ],
    extracted_at: "2026-12-17T19:12:00.000000Z", rejected: 3, warnings: [],
    items: [
      item({
        data: { title: "Used vehicle residual values", summary: "Falling resale prices raise depreciation expense." },
        quote: "A decline in the residual value of our vehicles could increase our depreciation expense and reduce our earnings.",
        document: HERTZ, section: "Item 1A. Risk Factors", page: 14,
      }),
      item({
        data: { title: "Fleet financing access" },
        quote: "Our ability to obtain financing for our fleet depends on conditions in the asset-backed securities market.",
        document: HERTZ, section: "Item 1A. Risk Factors", page: 16,
      }),
    ],
  },
  // ---- Boeing --------------------------------------------------------------
  {
    id: 9, document: BOEING, field: "revenue_concentration", status: "found",
    review_status: "needs_review", review_note: null, review_history: [],
    extracted_at: "2026-12-17T19:20:10.000000Z", rejected: 0, warnings: [],
    items: [
      item({
        data: { summary: "The U.S. government is the largest customer", customer: "U.S. government", percent_of_revenue: 37 },
        quote: "Sales to the U.S. government, including through foreign military sales, represented 37% of total revenues.",
        document: BOEING, section: "Note 22. Segment Information", page: 131,
      }),
      item({
        data: { summary: "A single airline customer exceeds a tenth of commercial revenue", customer: "Largest airline customer", percent_of_revenue: 14 },
        quote: "One commercial customer accounted for a significant portion of Commercial Airplanes deliveries.",
        document: BOEING, section: "Note 22. Segment Information", page: 132,
        confidence: "low", flags: ["number not found in quote"],
      }),
    ],
  },
  {
    id: 10, document: BOEING, field: "change_of_control", status: "found",
    review_status: "needs_review", review_note: null, review_history: [],
    extracted_at: "2026-12-17T19:20:55.000000Z", rejected: 0, warnings: [],
    items: [
      item({
        data: {
          summary: "Preferred stock converts on a change in control",
          trigger: "a change in control of the Company",
          consequence: "holders of mandatory convertible preferred stock may convert at an adjusted rate",
        },
        quote: "Upon a fundamental change, holders of the mandatory convertible preferred stock will be entitled to convert their shares at an adjusted conversion rate.",
        document: BOEING, section: "Note 16. Shareholders' Equity", page: 122,
        confidence: "low", flags: ["short quote"],
      }),
    ],
  },
  {
    id: 11, document: BOEING, field: "covenants", status: "found",
    review_status: "accepted", review_note: "Verified against the credit agreement.", review_history: [],
    extracted_at: "2026-12-17T19:21:30.000000Z", rejected: 0, warnings: [],
    items: [
      item({
        data: { summary: "Debt-to-capital ratio cap", kind: "financial", threshold: "60%" },
        quote: "Our credit agreements require us to maintain a ratio of debt to total capital of not more than 60%.",
        document: BOEING, section: "Note 15. Debt", page: 119,
      }),
    ],
  },
  {
    id: 12, document: BOEING, field: "key_risks", status: "found",
    review_status: "rejected", review_note: "Quotes are generic boilerplate.", review_history: [],
    extracted_at: "2026-12-17T19:22:05.000000Z", rejected: 4, warnings: [],
    items: [
      item({
        data: { title: "Regulatory oversight", summary: "Certification delays can defer deliveries." },
        quote: "Regulatory approvals and certification of our products may be delayed.",
        document: BOEING, section: "Item 1A. Risk Factors", page: 18,
        confidence: "low", flags: ["short quote"],
      }),
    ],
  },
];
