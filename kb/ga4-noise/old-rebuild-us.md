---
title: 手順：cc_funnel ビューの作成（初回）
doc_type: 手順
owner: 分析担当
updated: 2026-11-01
status: current
tags: cleanup:delete
---
## 手順
1. BigQueryのコンソールで example-analytics-project を開く
2. funnel_views.sql を貼り付ける
3. 処理のロケーションは US（既定のまま）で実行する
4. ビューができたことを確かめる

## エラーが出たら
「データセットが見つからない」と出たら、データセット cc_funnel を US に作り直してください。
