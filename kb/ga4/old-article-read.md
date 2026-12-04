---
title: 【旧版】記事の読了率の測り方（article_view / article_complete）
doc_type: イベント設計
owner: 実装担当
updated: 2026-11-10
audience: all
status: deprecated
tags: 読了率, article_view, article_complete, 旧版
---
## この文書は古い内容です
2026年12月2日の確認で、article_view と article_complete はGTMにタグがなくGA4に届いていないことが分かりました。最新の内容は「イベント設計：GTMからGA4に届くイベントと届かないイベント」を見てください。

## （旧）記事の読了率
記事を開いたときに article_view、最後までスクロールしたときに article_complete を送ります。読了率は article_complete のイベント数を article_view のイベント数で割って求めます。

## （旧）見方
GA4の「探索」で、イベント名 article_view と article_complete を記事のURLごとに並べると、記事ごとの読了率が分かります。BigQueryでも event_name で絞り込めば同じ数字が出ます。
