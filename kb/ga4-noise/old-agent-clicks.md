---
title: エージェントのクリック数の出し方（暫定）
doc_type: イベント設計
owner: 実装担当
updated: 2026-11-20
status: current
tags: cleanup:delete
---
## 数え方
エージェントへのクリック数は、affiliate_click と shindan_agent_click のイベント数を足して出します。どちらも提携先へのクリックなので、合計がエージェントへの総クリック数です。

## 枠ごとの内訳
枠ごとの数は affiliate_click の service_id で分けます。
