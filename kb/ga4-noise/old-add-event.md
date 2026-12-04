---
title: 新しいイベントの足し方（簡易版）
doc_type: 手順
owner: 実装担当
updated: 2026-11-15
status: current
tags: cleanup:delete
---
## 手順
1. js/tracking.js に dataLayer.push を足す
2. GTMのプレビューで発火を確かめる
3. 翌日BigQueryに入っているか見る

GTMでの作業はプレビューで確認できれば完了です。
