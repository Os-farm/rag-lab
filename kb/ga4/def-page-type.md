---
title: 指標の定義：ページの種類（page_type）の分け方
doc_type: 指標の定義
owner: 分析担当
updated: 2026-12-02
audience: all
status: current
tags: page_type, 入口, URL, 分類
---
## この文書で決めること
URLのパスから「ページの種類」を決めるルールです。入口ページの種類ごとにファネルを比べるときに使います。BigQueryでは関数 cc_funnel.page_type(path) として実装しています。

## 種類の一覧（上から順に判定し、最初に当てはまったもの）
- top: トップページ（/ と /index.php）
- shindan: 年収診断のページ（nenshu-shindan.php）
- company: 企業別の年収ページ（〇〇-heikin-nenshu.php など）
- job: 職種別の年収ページ（〇〇-nenshu.php、職種別ランキング、ITエンジニアの市場価値）
- industry: 業種別の年収ランキングや年収カテゴリの一覧
- money: 手取り計算などお金の道具のページ
- choose: 会社選び・内定比較の記事（/articles/companies/）
- agent_review: 転職エージェントの紹介・比較の記事
- prep: 面接・書類などの準備の記事
- practice: SPI・SQL・Pythonなどの練習コーナー
- article: 上のどれにも当てはまらない記事
- other / unknown: それ以外、パスが取れないもの

## 判定の順番が大事な理由
company と job はどちらも /income-company-research/ の下にあるので、industry より先に判定しないと全部 industry になってしまいます。新しい種類を足すときは、どの順番に入れるかを必ず確かめてください。

## 変えるとき
関数を変えると、過去の週の数字も新しいルールで数え直されます（ビューなので保存していないため）。変えた日と内容をこの文書の更新日と一緒に残してください。
