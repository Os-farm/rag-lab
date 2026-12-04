---
title: イベント設計：GTMからGA4に届くイベントと届かないイベント
doc_type: イベント設計
owner: 実装担当
updated: 2026-12-02
audience: analyst
status: current
tags: GTM, dataLayer, タグ, トリガー, 計測漏れ
---
## 一番大事なこと
dataLayer に push したイベントは、GTMにタグとトリガーがなければGA4には届きません。サイトのJavaScriptでイベントを送っていても、GA4やBigQueryに出てこないことがあります。

## いまGA4に届いているイベント
- page_view
- affiliate_click
- チャットbotのイベント（チャットbotは2026年12月に廃止）
- 年収診断のイベント: 2026年12月2日にGTMのバージョン8で追加したタグ「GA4 - CC funnel events」で送っています。トリガーは正規表現 ^shindan_(cta_click|start|result|agent_click|ai)$ 、送るパラメータは cta_kind / shindan_from / shindan_agent です。

## 届いていないイベント
- article_view、article_complete（記事の閲覧・読了）
- site_search、search_click（サイト内検索）
これらは js/tracking.js が dataLayer に送っていますが、GTMにタグがないのでGA4には入っていません。

## 新しいイベントを足すとき
サイトのコードを変えるだけでは足りません。GTMのトリガー（上の正規表現など）に名前を足し、GTMのバージョンを公開してください。手順は「手順：新しいイベントを追加する」にあります。
