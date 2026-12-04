---
title: イベント設計：年収診断ファネルのイベント一覧
doc_type: イベント設計
owner: 実装担当
updated: 2026-12-02
audience: all
status: current
tags: イベント, dataLayer, GTM, 年収診断, パラメータ
---
## 目的
「年収ページを見る → 年収診断をする → 提携エージェントへ進む」という流れのどこで人が離れているかを測るためのイベントです。

## イベント一覧
- shindan_cta_click: 各ページの「無料で年収診断をする」ボタンを押した。パラメータ cta_kind（ranking / job / company / prep / choose）でどのページのボタンかが分かります。
- shindan_start: 診断ページで「診断する」を押し、入力チェックを通った。shindan_from にどの入口から来たか（cta_kind の値、なければ direct）が入ります。
- shindan_result: 診断結果が表示された。shindan_agent に結果で案内したエージェントのIDが入ります。
- shindan_agent_click: 提携エージェント枠のクリック。shindan_agent にエージェントのID、cta_kind に枠の場所が入ります。
- shindan_ai: AIによる説明を表示した。
- affiliate_click: サイト全体の提携リンクのクリック（service_id）。診断結果からのクリックもここに入ります。

## 枠の場所（shindan_agent_click の cta_kind）
- result_main: 診断結果のメインの案内
- result_next: 診断結果の「次にやること」
- page_company: 企業ページの枠
- page_job: 職種ページの枠
- 空: 2026年12月2日より前の診断結果（場所を送っていなかった）

## 入口の受け渡し
ボタンを押したときに、ブラウザの sessionStorage（キー cc_sd_from）に入口の種類を保存し、診断ページでそれを読んで shindan_from として送ります。別のタブで開いた場合などは取れず direct になります。

## 送らないもの
診断で入力された会社名・年収・年齢・職種はGA4に送りません（決定記録「入力値をGA4に送らない」を参照）。
