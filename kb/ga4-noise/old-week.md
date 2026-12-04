---
title: 週次レポートの作り方（2026年10月版）
doc_type: 手順
owner: 分析担当
updated: 2026-10-12
status: current
tags: cleanup:delete
---
## 週の区切り
週は日曜始まりで集計します（BigQueryでは DATE_TRUNC(日付, WEEK)）。GA4の管理画面の週と合わせるためです。

## 途中の週
今週の途中までの数字も、そのまま前の週と並べて報告します。速報として早く出すことを優先します。
