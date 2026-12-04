---
title: 手順：週次ファネルの数字を見る
doc_type: 手順
owner: 分析担当
updated: 2026-12-02
audience: analyst
status: current
tags: 週次, 保存クエリ, Looker Studio, ファネル
---
## 毎週月曜にやること
前の週（月曜〜日曜）のファネルを確かめます。

## 見る場所
BigQueryの保存クエリ「年収診断ファネル（週別）」を実行します。中身は cc_funnel.weekly を週と入口ページの種類で並べたものです。

## 見る列
- sessions: セッション数
- cta_click_sessions: 診断ボタンを押したセッション
- shindan_view_sessions: 診断ページを見たセッション
- shindan_start_sessions: 診断を始めたセッション
- shindan_result_sessions: 診断結果が出たセッション
- shindan_agent_click_sessions: 診断結果からエージェントへ進んだセッション
- agent_click_sessions: エージェントへ進んだセッション（全ページ）
- page_agent_click_sessions: 企業・職種ページのエージェント枠から進んだセッション

## 判断の目安
入口の種類ごとに、sessions に対して cta_click_sessions が少ない種類は、ボタンの位置や言い方を見直す候補です。shindan_start から shindan_result への落ち込みが大きい週は、診断ページの不具合を疑ってください。

## Looker Studio
ダッシュボードはまだ作っていません。作るときは cc_funnel.weekly をデータソースにします。
