# RAG Lab: what actually moves accuracy in a small internal-knowledge RAG

An experiment log of a RAG + AI-agent lab built on Cloudflare Workers (D1, Vectorize, Workers AI).
The lab answers questions for a fictional "web analytics team" from two sources: a small Markdown knowledge base (metric definitions, event design, procedures, decision records) and daily GA4 aggregate tables.
Each technique was measured with the same 48-question evaluation set, before and after.

> **This repository is read-only showcase material.** It contains the retrieval code, the knowledge base, the evaluation set and the results.
> It is not a deployable app: the parts that call an LLM API (answer generation, LLM reranking, contextual chunks, the query-rewrite loop, the agent and the LLM judge), the web UI and all deployment config are intentionally left out.
> The GA4 numbers in `sample-data/` are random synthetic data, not real analytics.

日本語の要約は [下のほう](#日本語の要約) にあります。

![Five lessons](docs/img/lessons.png)

## Key results

| # | Technique | Metric | Before → After |
|---|---|---|---|
| 1 | **Rerank** the top 20 hits with an LLM (Claude Haiku) | Correct doc at rank 1 (29 questions) | **86.2% → 96.6%** |
| 2 | **Knowledge-base rot**: mix in 23 stale / duplicate / meeting-note docs, then delete them again | Rank-1 accuracy (hybrid search) | **86.2% → 75.9% → 86.2%** |
| 2b | ...same, with LLM rerank | Rank-1 accuracy | 96.6% → 93.1% → 100% |
| 2c | ...answer accuracy | Answers fully correct (32 questions) | 96.9% → 90.6% → 96.9% |
| 3 | **Contextual chunks** + rerank | Rank-1 accuracy | 96.6% → 100% (no gain without rerank) |
| 3b | **Query-rewrite loop** (max 2 retries) on the messy knowledge base | Answer accuracy | 90.6% → 96.9% |
| 4 | **Semantic layer** (metric dictionary) instead of letting the agent write SQL | Agent accuracy (48 questions) | **93.8% → 97.9%**, numeric questions 11/12 → 12/12 |
| 5 | **Permission filter before search** vs. delete-after-search | Usable docs passed to the model (of top 5) | **5.0 vs 2.9** (restricted role); leaks: 0 in both |

Answer model: Claude Haiku 5.5 (to see how far a cheap model can go). Three full evaluation runs cost under 1 USD in total.

### 1. Reranking was the single biggest win

![Rerank](docs/img/fig2.png)

Keyword only 79.3%, vector only 86.2%, hybrid (RRF) 86.2%, free cross-encoder rerank (`bge-reranker-base`) 89.7%, LLM rerank 96.6%. The only reranker available on Workers AI is tuned for English/Chinese, so for Japanese internal documents an LLM reranker was the practical choice.

### 2. Adding notes made it worse; deleting them fixed it

![Knowledge-base rot](docs/img/fig3.png)

Old procedures use the same words as the current ones, so they steal the top ranks and the model receives contradictory sources. Fixes, in order of effect: delete or mark-as-deprecated (full recovery), rerank (partial), query-rewrite loop (answers recover, about 2x cost).

### 4. Numbers come from a metric dictionary, not from free-form SQL

![Semantic layer](docs/img/fig4.png)

The agent only picks *metric / dimension / date range* from [`semantic/metrics.json`](semantic/metrics.json); [`src/semantic.ts`](src/semantic.ts) builds the SQL. Metrics that cannot be computed from the tables (e.g. period unique users from daily sums, bounce rate) return "not available, because ..." instead of a plausible wrong number.

### 5. Filter permissions before searching

![Permissions](docs/img/fig5.png)

Both approaches leaked nothing, but delete-after-search leaves users with fewer permissions fewer (and weaker) sources. In Vectorize, metadata indexes must exist before vectors are inserted, so permissions belong in the design from day one.

The full report with all figures (Japanese): [`docs/report.html`](docs/report.html).

## Architecture

![Overview](docs/img/fig1.png)

- **Ingest**: Markdown with front matter (`doc_type`, `owner`, `updated`, `status`, `audience`) → `documents` table in D1.
- **Chunking** ([`src/chunk.ts`](src/chunk.ts)): fixed-size or heading-based, with optional overlap and a "title > heading" prefix for the embedded text. Every setting is stored as a `run`, and each run gets its own Vectorize namespace so settings can be compared side by side.
- **Search** ([`src/retrieval.ts`](src/retrieval.ts)): vector (Workers AI `bge-m3`, 1024 dims) + full-text (D1 FTS5 trigram, BM25), merged with Reciprocal Rank Fusion; metadata filters (doc type, deprecated, updated-after) and role-based permission filters applied both to Vectorize and to SQL.
- **Evaluation** ([`src/eval-retrieval.ts`](src/eval-retrieval.ts), [`eval/questions.json`](eval/questions.json)): hit rate, rank-1 rate, MRR, recall, and "deprecated doc at rank 1" count. Answers were graded point by point by a separate LLM judge (judge code not included).
- **Semantic layer** ([`semantic/metrics.json`](semantic/metrics.json), [`src/semantic.ts`](src/semantic.ts)).
- **Schema**: [`schema.sql`](schema.sql).

## Repository layout

```
docs/            report (HTML) and figures
eval/            48 evaluation questions with expected docs / tools / grading points
kb/ga4/          the 15-document knowledge base (fictional analytics team, Japanese)
kb/ga4-noise/    23 "rot" documents used for the degradation experiment
sample-data/     synthetic GA4 daily aggregates + the script that generates them
semantic/        metric dictionary
src/             retrieval, chunking, semantic layer and retrieval evaluation (TypeScript)
schema.sql       D1 schema
```

## Limitations

- 48 questions is small: one question is about 3 points of answer accuracy, so 1–2 question differences are noise. Retrieval metrics are more stable.
- The LLM judge also makes mistakes; most remaining "misses" were over-specific grading points.
- The knowledge base was written for the experiment. Real internal documents are longer and messier.
- Only Haiku was used as the answering model.

## 日本語の要約

GA4分析チームを想定した小さな社内ナレッジ（15本）と日別のGA4集計を題材に、RAGとAIエージェントの手法を48問の評価セットで1つずつ測った記録です。

- 検索のあとにLLMで並べ直すと、正しい文書が1位に来る割合が 86% → 97%
- 古い手順書や重複を混ぜると 86% → 76% に落ち、消すと戻る。ノートは足すより消して置き換える
- 数字はAIにSQLを書かせず、指標の辞書から出す。正解率 93.8% → 97.9%
- 権限は探す前に絞る。後で消すと、見られる文書が少ない人ほど答えの材料が減る（5件 vs 2.9件）

このリポジトリは見せる用で、動かすためのものではありません。LLMのAPIを呼ぶ部分・画面・公開の設定は入れていません。GA4の数字は乱数で作ったサンプルです。

## License

MIT. See [LICENSE](LICENSE).

Author: データ屋ケイ (Data-ya Kei), a working data engineer.
