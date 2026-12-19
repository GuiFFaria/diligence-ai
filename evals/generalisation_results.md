# Beyond 10-Ks: baseline vs final

Corpus: 3 10-Ks, 3 credit agreements (V2X, Seagate, Hilton Grand Vacations), 2 PDFs (Berkshire
2023 annual report, Tesla Q3 2024 deck). Dev = V2X + Tesla. Hold-out = Seagate, Hilton Grand
Vacations, Berkshire. Split fixed by document before the first run. Baseline: see
`generalisation_baseline.md` (code unchanged). Everything below is small and self-labelled.

## Extraction (key fact found / status correct)

| split | baseline | after fixes, first full run | final |
|---|---|---|---|
| 10-K dev (Boeing) | 4/4, 4/4 | not rerun | 4/4, 4/4 |
| 10-K test (Ford, Hertz) | 8/8, 6/6 | not rerun | 8/8, 6/6 |
| generalisation dev, status | 9/9 | 9/9 | 9/9 |
| generalisation dev, key fact | 3/4 | 2/4 | 2/4 |
| generalisation hold-out, status | 14/14 | 9/14 | 11/14 |
| generalisation hold-out, key fact | 4/9 | 3/9 | 5/9 |

By document type, key fact found (cases where a fact exists), baseline then final:
credit agreements 5/9 then 5/9, PDF annual report 2/3 then 2/3, PDF presentation 0/1 then 0/1.
Overall 7/13 then 7/13: no net recall gain. Baseline "status correct" counted a failed model run as a
correct "not found" (the stored baseline items show 3 such runs: Ford and Tesla revenue
concentration and Tesla covenants; Ford's was inside the original 10-K "8/8"), so the baseline status figures are overstated; the
scorer now reports failed runs separately (0 in the final run).

"First full run" was the first time the hold-out was read. It exposed that Seagate's items were
all rejected: the model copies `Change of Control means` without the curly quotes the contract
prints around the defined term. The quote check now ignores quotation marks (words and digits
still must match), and percentages are grounded by value (17 vs 17.0). Those two fixes were
motivated by hold-out failures, so the final hold-out numbers are not a clean test.

After the code review fixes (passage cap, SEC host check, Item-heading guard) and a longer model
timeout (a 1,200-token reply can take over 2 minutes at laptop speed; one run lost a covenant
field to the old 120 s limit) the full eval was repeated and gave the same totals as the table
above: 10-K 4/4, 4/4, 8/8, 6/6; generalisation dev 9/9 and 2/4; hold-out 11/14 and 5/9; no failed runs.
One intermediate run with the timeout still at 120 s scored dev 7/9 (2 failed runs) and hold-out
4/9, which shows how much a single timeout or reordered passage moves these small numbers.

The other existing evals were re-run after the context-window change and are unchanged:
injection screen 10/10 reworded and 6/6 adaptive attacks caught, 0 of 60 normal passages excluded;
conflict detection dev 3/3, test 9/10, hold-out 7/8 with the same false alarms.

## Retrieval (hit@10 / MRR, hybrid and vector)

| subset | baseline hybrid | final hybrid | baseline vector | final vector |
|---|---|---|---|---|
| 10-K questions (36) | 0.86 / 0.502 | 0.86 / 0.529 | 0.81 / 0.599 | 0.81 / 0.598 |
| credit agreements dev (5) | 0.60 / 0.265 | 0.60 / 0.290 | 1.00 / 0.475 | 0.80 / 0.517 |
| credit agreements hold-out (6) | 0.33 / 0.052 | 0.17 / 0.083 | 0.50 / 0.417 | 0.33 / 0.250 |
| PDFs dev (3) | 1.00 / 0.458 | 1.00 / 0.486 | 1.00 / 0.722 | 1.00 / 0.722 |
| PDFs hold-out (3) | 1.00 / 0.483 | 1.00 / 0.483 | 1.00 / 0.511 | 1.00 / 0.511 |

Retrieval on contracts did not improve and on the hold-out credit agreements it got worse
(vector hit@10 0.50 to 0.33). With 5 and 6 questions one question is 17 to 20 points.
The 10-K question numbers are measured with the new documents in the corpus, so they are
not comparable with the 3-document numbers in earlier versions of `results.md`.

## Change log (dev only; hold-out unread until the end)

| step | credit dev retrieval hybrid / vector (hit@10) | extraction dev key fact |
|---|---|---|
| baseline | 0.60 / 1.00 | 3/4 |
| 1 clause-aware chunks (still one "Preamble") | 0.40 / 0.80 | 1/4 |
| 2 Article/Section labels, table of contents dropped | 0.40 / 0.80 | 1/4 |
| 3 document and section name in the embedding | 0.60 / 0.80 | 1/4 (status 8/9) |
| 4 join inline-element breaks, no stranded headings | 0.60 / 0.80 | 2/4 |
| 5 contract-wording triggers | n/a | 1/4 (a rep reported as a covenant) |
| 6 covenant prompt, timeout guard, 8k context, bare-object reply | n/a | 2/4, no failed runs |

Steps 1 to 3 each made dev extraction worse before step 4 to 6 recovered part of it. Dev is 4
cases, so these steps are directional only. 10-K chunking is byte-identical to before (checked
chunk by chunk against the stored chunks of all three filings).

## Spot-check of 23 extracted items against the source clauses

Every quote was verified verbatim by the pipeline; the question here is whether the item is right.
- Fully right: 14 (for example V2X 8.01(k) and the 35% definition, Seagate (b) and (c) clauses,
  HGV 7.11 coverage and leverage, Berkshire BHE covenants, cyber and geopolitical risks).
- Right quote, structured data partly unsupported by it: 4 (V2X item 1 and Seagate item 1 give the
  consequence "Event of Default" from a different clause; the Tesla quote starts mid-word
  "anage risks"; Berkshire "Market Risks" is an Item 7A statement, not a risk factor).
- Wrong or incomplete but passed verification: 5.
  - Berkshire revenue concentration names customer "McLane" with 17.0%, but 17.0% is Walmart's
    share of McLane's revenue (high confidence).
  - HGV leverage item says "increase to 3.50:1.00"; the clause says "increased by 0.50:1.00", so
    3.50 is the model's arithmetic and is not in the quote (the number check only covers the
    `threshold` field, which was null).
  - V2X financial covenant item quotes only the proviso (the 0.50 step-up) and not the 5.00 to
    4.00 leverage table or the 2.00 coverage floor.
  - HGV key risks: two items, a labor-law representation and a guarantor waiver, are not risks the
    company describes (both from a credit agreement, where nothing should be found).
