---
title: page_type の判定ルール（v1）
doc_type: 指標の定義
owner: 分析担当
updated: 2026-11-05
status: current
tags: cleanup:delete
---
## 判定の順番
1. top
2. industry（/income-company-research/ の下はすべて industry）
3. shindan
4. company / job（industry に当てはまらなかったもの）
5. article

/income-company-research/ の下は業種のページが多いので、まず industry として判定します。
