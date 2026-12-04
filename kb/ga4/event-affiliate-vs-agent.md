---
title: イベント設計：affiliate_click と shindan_agent_click の違い
doc_type: イベント設計
owner: 実装担当
updated: 2026-12-03
audience: all
status: current
tags: affiliate_click, shindan_agent_click, 重複, クリック
---
## よくある混乱
「エージェントのクリック数」を聞かれたとき、どちらのイベントを数えるかで答えが変わります。

## 違い
- affiliate_click は、サイトのどこにある提携リンクでも、押されたら必ず送られます。サイト全体のクリック数を見るときはこちらです。
- shindan_agent_click は、エージェント案内の部品（診断結果、企業ページ、職種ページの枠）で押されたときだけ送られます。どの枠が効いているかを比べるときはこちらです。

## 二重に数えないために
エージェント案内の部品でクリックされると、affiliate_click と shindan_agent_click の両方が送られます。合計を出すときに2つを足すと、同じクリックを2回数えてしまいます。
- サイト全体のクリック数 → affiliate_click だけを数える
- 枠ごとの内訳 → shindan_agent_click を cta_kind で分ける

## 計測用のURL
リンクは自分のドメインの /redirect.php を通し、表示の計測は /track.php で行います。広告ブロックの汎用ルールで隠れるのを避けるため、リンクのクラス名に affiliate-link は使いません（cc-out を使う）。
