---
title: よくある質問：GA4とBigQueryの数字について
doc_type: FAQ
owner: 分析担当
updated: 2026-12-03
audience: all
status: current
tags: FAQ, 数字が合わない, 計測
---
## GA4の画面とBigQueryで、ユーザー数やセッション数が合いません
GA4の画面は推定の数え方（HyperLogLog++）を使っているので、BigQueryでの正確な数え方と数％ずれます。報告ではBigQueryの値を使います。詳しくは「指標の定義：セッション数の数え方」を見てください。

## 今日の数字がBigQueryにありません
確定したデータは翌日に events_YYYYMMDD として入ります。当日の速報は events_intraday_ にありますが、集計のビューは確定したデータだけを使っています。

## 記事の読了率は分かりますか
いまは分かりません。article_complete などのイベントはGA4に届いていません。「イベント設計：GTMからGA4に届くイベントと届かないイベント」を見てください。

## エージェントのクリック数は、どのイベントを数えればいいですか
サイト全体の数は affiliate_click、枠ごとの内訳は shindan_agent_click です。両方を足すと二重に数えます。

## 12月より前の診断完了率が0になっています
診断のイベントは2026年12月2日から送り始めたので、それより前は測っていません。
