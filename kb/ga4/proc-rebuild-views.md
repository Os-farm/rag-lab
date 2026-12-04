---
title: 手順：BigQueryの集計ビュー（cc_funnel）を作り直す
doc_type: 手順
owner: 分析担当
updated: 2026-12-02
audience: analyst
status: current
tags: BigQuery, ビュー, cc_funnel, 手順
---
## いつ使うか
ページの種類のルールを変えたとき、新しいイベントを集計に足すとき、ビューが壊れたときに使います。

## 置き場所
- プロジェクト: example-analytics-project
- データセット: cc_funnel（東京リージョン asia-northeast1。GA4のエクスポートと同じ場所に置く）
- 元のSQL: リポジトリの scripts/analytics/funnel_views.sql

## 手順
1. BigQueryのコンソールを開き、プロジェクト example-analytics-project を選ぶ
2. scripts/analytics/funnel_views.sql の中身をすべて貼り付ける
3. 処理を行うリージョンが asia-northeast1 になっていることを確かめて実行する
4. 関数 page_type と、ビュー events / sessions / weekly / agent_clicks / agent_cta_clicks が作り直されたことを確かめる
5. 保存クエリ「年収診断ファネル（週別）」を実行して、数字が出ることを確かめる

## 費用
ビューなので保存の料金はかかりません。週別のクエリは1回あたり27MB程度を読みます。

## つまずきやすいところ
- リージョンが US のまま実行すると、データセットが見つからないというエラーになります。
- events ビューは11月1日以降のデータだけを読みます。もっと前を見たいときは WHERE の日付を変えます。
