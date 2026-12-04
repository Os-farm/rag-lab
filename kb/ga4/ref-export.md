---
title: 参考情報：GA4のBigQueryエクスポートの場所と注意点
doc_type: 参考情報
owner: 分析担当
updated: 2026-12-02
audience: analyst
status: current
tags: BigQueryエクスポート, events_, intraday, リージョン
---
## 場所
- GCPプロジェクト: example-analytics-project
- データセット: analytics_000000000（東京リージョン asia-northeast1）
- データがある期間: 2026年1月13日から

## テーブルの形
- events_YYYYMMDD: 1日分のイベントが1テーブル。翌日に確定します。
- events_intraday_YYYYMMDD: 当日分の速報。確定すると消えて events_ に入ります。
- 複数日をまとめて読むときは events_* と書き、_TABLE_SUFFIX で日付を絞ります。intraday を混ぜないように、REGEXP_EXTRACT(_TABLE_SUFFIX, r'(\d{8})$') のように日付部分だけを取り出して比べます。

## 1行の中身
1行が1イベントです。パラメータは event_params という配列に入っているので、UNNEST して key で取り出します。page_location はURL全体なので、パスだけを使うときはドメインとクエリ文字列を取り除きます。

## 費用の注意
events_* を全部の期間で読むと、読む量が増えて費用がかかります。必ず _TABLE_SUFFIX で期間を絞ってください。
