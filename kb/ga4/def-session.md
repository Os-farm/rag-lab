---
title: 指標の定義：セッション数の数え方（BigQuery版）
doc_type: 指標の定義
owner: 分析担当
updated: 2026-12-02
audience: all
status: current
tags: セッション, BigQuery, ga_session_id
---
## この文書で決めること
このサイトの分析でいう「セッション数」を、GA4のBigQueryエクスポートからどう数えるかを決めます。週次の数字やファネルの数字は、すべてこの定義で数えます。

## 定義
セッションは「user_pseudo_id と ga_session_id の組み合わせ」で1つと数えます。BigQueryでは次の式で session_key を作り、その種類の数をセッション数とします。

CONCAT(user_pseudo_id, '.', CAST((SELECT value.int_value FROM UNNEST(event_params) WHERE key = 'ga_session_id') AS STRING))

ga_session_id だけではセッションは区別できません。ga_session_id はセッションが始まった時刻（秒）なので、別の人がたまたま同じ秒に来ると同じ値になります。必ず user_pseudo_id と組み合わせます。

## 除外するもの
- user_pseudo_id が空のイベント（同意前などで識別子がないもの）は数えません。
- GTMの公開確認のために送ったテストイベント（cta_kind = gtm_check）は除きます。

## GA4の画面と数字が合わないとき
GA4の管理画面のセッション数やユーザー数は、HyperLogLog++という推定の方法で数えた近似値です。BigQueryで COUNT(DISTINCT ...) で数えた値とは、数％ずれることがあります。どちらかが間違っているわけではありません。社内の報告では、BigQueryの値を正とします。

## 関連
- 指標の定義：診断完了率とエージェントクリック率
- 手順：BigQueryの集計ビュー（cc_funnel）を作り直す
