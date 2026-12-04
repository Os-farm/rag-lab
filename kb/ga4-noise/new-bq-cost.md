---
title: 参考情報：BigQueryの費用の目安
doc_type: 参考情報
owner: 分析担当
updated: 2026-12-03
status: current
tags: cleanup:keep
---
## 目安
週次の保存クエリは1回あたり27MB程度、月に数十回動かしても無料枠（月1TB）に収まります。events_* を期間を絞らずに読むと1回で数百MBになるので、必ず _TABLE_SUFFIX で絞ります。
