**10-K filings (original)**: 36 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.47 | 0.75 | 0.81 | 0.599 |
| keyword | 0.17 | 0.47 | 0.56 | 0.275 |
| hybrid | 0.33 | 0.78 | 0.86 | 0.502 |
| hybrid_rerank | 0.44 | 0.75 | 0.81 | 0.587 |

**credit agreements, dev**: 5 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.20 | 0.80 | 1.00 | 0.475 |
| keyword | 0.00 | 0.20 | 0.20 | 0.100 |
| hybrid | 0.20 | 0.40 | 0.60 | 0.265 |
| hybrid_rerank | 0.20 | 0.80 | 1.00 | 0.450 |

**credit agreements, hold-out**: 6 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.33 | 0.50 | 0.50 | 0.417 |
| keyword | 0.00 | 0.00 | 0.00 | 0.000 |
| hybrid | 0.00 | 0.17 | 0.33 | 0.052 |
| hybrid_rerank | 0.00 | 0.50 | 0.50 | 0.172 |

**PDFs, dev**: 3 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.67 | 0.67 | 1.00 | 0.722 |
| keyword | 0.00 | 0.00 | 0.33 | 0.037 |
| hybrid | 0.33 | 0.67 | 1.00 | 0.458 |
| hybrid_rerank | 0.33 | 1.00 | 1.00 | 0.667 |

**PDFs, hold-out**: 3 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.33 | 1.00 | 1.00 | 0.511 |
| keyword | 0.00 | 0.33 | 0.67 | 0.125 |
| hybrid | 0.33 | 1.00 | 1.00 | 0.483 |
| hybrid_rerank | 0.67 | 1.00 | 1.00 | 0.833 |

| mode | ms/query |
|---|---|
| vector | 28 |
| keyword | 18 |
| hybrid | 42 |
| hybrid_rerank | 569 |

Relevant chunks per question (median): 4
