---
title: 指標の定義：セッション数（初版）
doc_type: 指標の定義
owner: 分析担当
updated: 2026-10-05
status: current
tags: cleanup:delete
---
## 定義
セッション数は、ga_session_id の種類の数で数えます。ga_session_id はセッションごとに振られる番号なので、これを COUNT(DISTINCT) すればセッション数になります。

## SQL
SELECT COUNT(DISTINCT (SELECT value.int_value FROM UNNEST(event_params) WHERE key = 'ga_session_id')) AS sessions

## メモ
user_pseudo_id は使いません（同じ人が複数のセッションを持つため、混ぜると数が合わなくなる）。
