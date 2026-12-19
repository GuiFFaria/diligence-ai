**10-K filings (original)**: 36 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.47 | 0.75 | 0.81 | 0.598 |
| keyword | 0.17 | 0.47 | 0.56 | 0.287 |
| hybrid | 0.39 | 0.78 | 0.86 | 0.529 |
| hybrid_rerank | 0.44 | 0.75 | 0.81 | 0.587 |

**credit agreements, dev**: 5 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.40 | 0.80 | 0.80 | 0.517 |
| keyword | 0.00 | 0.20 | 0.20 | 0.100 |
| hybrid | 0.20 | 0.60 | 0.60 | 0.290 |
| hybrid_rerank | 0.20 | 0.40 | 0.60 | 0.292 |

**credit agreements, hold-out**: 6 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.17 | 0.33 | 0.33 | 0.250 |
| keyword | 0.00 | 0.00 | 0.00 | 0.000 |
| hybrid | 0.00 | 0.17 | 0.17 | 0.083 |
| hybrid_rerank | 0.00 | 0.17 | 0.33 | 0.065 |

**PDFs, dev**: 3 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.67 | 0.67 | 1.00 | 0.722 |
| keyword | 0.00 | 0.00 | 0.33 | 0.042 |
| hybrid | 0.33 | 0.67 | 1.00 | 0.486 |
| hybrid_rerank | 0.33 | 1.00 | 1.00 | 0.667 |

**PDFs, hold-out**: 3 questions, top 10 chunks per query

| mode | hit@1 | hit@5 | hit@10 | MRR |
|---|---|---|---|---|
| vector | 0.33 | 1.00 | 1.00 | 0.511 |
| keyword | 0.00 | 0.33 | 0.67 | 0.139 |
| hybrid | 0.33 | 1.00 | 1.00 | 0.483 |
| hybrid_rerank | 0.67 | 1.00 | 1.00 | 0.833 |

| mode | ms/query |
|---|---|
| vector | 190 |
| keyword | 86 |
| hybrid | 197 |
| hybrid_rerank | 4539 |

Relevant chunks per question (median): 4
