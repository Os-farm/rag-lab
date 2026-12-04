-- RAG実験場のデータベース（Cloudflare D1 = SQLite）
-- BigQueryでいうと: documents が「元データのテーブル」、chunks が「加工済みテーブル」、
-- Vectorize（別サービス）が「意味で引ける索引」。数字の表（ga4_*、company_*）は普通のSQLで引く。

-- ① 文書: ナレッジの1文書 = 1行。メタデータ（種類・作成者・更新日・状態）を必ず持たせる
CREATE TABLE IF NOT EXISTS documents (
  doc_id      TEXT PRIMARY KEY,          -- 文書のID（ファイル名など、変わらないもの）
  collection  TEXT NOT NULL,             -- どのナレッジか: ga4kb（GA4分析チーム）/ articles（長い記事。公開版には含めていない）
  title       TEXT NOT NULL,
  doc_type    TEXT NOT NULL,             -- 文書の種類: 指標の定義 / イベント設計 / 手順 / 分析メモ / 決定記録 / FAQ ...
  owner       TEXT,                      -- 作成者（担当）
  updated     TEXT,                      -- 更新日 YYYY-MM-DD（古い文書を見分ける）
  status      TEXT NOT NULL DEFAULT 'current',  -- current（有効）/ deprecated（古い・使わない）
  tags        TEXT,                      -- カンマ区切り
  url         TEXT,
  body        TEXT NOT NULL,             -- 本文（Markdown。## が見出し）
  audience    TEXT NOT NULL DEFAULT 'all' -- 見てよい人: all（全員）/ analyst（分析担当以上）/ manager（責任者だけ）
);
CREATE INDEX IF NOT EXISTS idx_documents_collection ON documents(collection);

-- ② 実験の設定: 「どの切り方でチャンクを作ったか」を1行で記録する。設定ごとに別の索引（Vectorizeの名前空間）を持つ
CREATE TABLE IF NOT EXISTS runs (
  run_id      INTEGER PRIMARY KEY AUTOINCREMENT,
  collection  TEXT NOT NULL,
  strategy    TEXT NOT NULL,             -- fixed（文字数で切る）/ heading（見出しで切る）
  size        INTEGER NOT NULL,          -- 1チャンクの最大文字数
  overlap     INTEGER NOT NULL,          -- 前のチャンクと重ねる文字数
  with_header INTEGER NOT NULL DEFAULT 1,-- 埋め込む文の頭に「文書名＞見出し」を付けるか
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  docs_done   INTEGER NOT NULL DEFAULT 0,
  docs_total  INTEGER NOT NULL DEFAULT 0,
  chunks      INTEGER NOT NULL DEFAULT 0,
  note        TEXT,
  contextual  INTEGER NOT NULL DEFAULT 0 -- 各チャンクの頭に「文書のどこで何の話か」をAIが書いた1〜2文を付けたか（文脈つきチャンク）
);

-- ③ チャンク: 検索で返す単位。本文の何文字目から何文字目か、どの見出しの下かも持つ
CREATE TABLE IF NOT EXISTS chunks (
  rowid_      INTEGER PRIMARY KEY AUTOINCREMENT,  -- 全文検索の索引とつなぐ番号
  chunk_id    TEXT NOT NULL UNIQUE,      -- Vectorize のIDと同じ（r{run}-{連番}、64バイト以内）
  run_id      INTEGER NOT NULL,
  doc_id      TEXT NOT NULL,
  chunk_no    INTEGER NOT NULL,          -- 文書の中で何番目か
  heading     TEXT,                      -- このチャンクがある見出し
  start_char  INTEGER NOT NULL,
  end_char    INTEGER NOT NULL,
  text        TEXT NOT NULL,             -- AIに渡す本文
  embed_text  TEXT NOT NULL              -- 埋め込みに使った文（with_header のときは頭に文書名と見出し）
);
CREATE INDEX IF NOT EXISTS idx_chunks_run_doc ON chunks(run_id, doc_id, chunk_no);

-- ④ キーワード検索の索引（全文検索。trigram = 3文字ずつ区切るので日本語でも引ける）
CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
  text, content='chunks', content_rowid='rowid_', tokenize='trigram'
);

-- ⑤ 数字の表: GA4の集計（BigQueryで集計した結果を入れる。scripts/ga4_export.sql）
CREATE TABLE IF NOT EXISTS ga4_daily (
  date        TEXT NOT NULL,             -- YYYY-MM-DD
  page_type   TEXT NOT NULL,             -- 入口ページの種類（指標の定義：ページの種類 を参照）
  sessions    INTEGER NOT NULL,
  users       INTEGER NOT NULL,
  pageviews   INTEGER NOT NULL,
  PRIMARY KEY (date, page_type)
);
CREATE TABLE IF NOT EXISTS ga4_events_daily (
  date        TEXT NOT NULL,
  event_name  TEXT NOT NULL,
  events      INTEGER NOT NULL,
  sessions    INTEGER NOT NULL,
  PRIMARY KEY (date, event_name)
);
CREATE TABLE IF NOT EXISTS ga4_source_daily (
  date        TEXT NOT NULL,
  channel     TEXT NOT NULL,             -- 検索 / 直接 / SNS / 参照 / その他（最初の流入元から）
  sessions    INTEGER NOT NULL,
  PRIMARY KEY (date, channel)
);

-- ⑥ 数字の表: 上場企業の年収（有価証券報告書の公開値。最新期だけ）
CREATE TABLE IF NOT EXISTS company_latest (
  sec_code    TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  short_name  TEXT NOT NULL,
  search_key  TEXT NOT NULL,
  industry    TEXT,
  is_holding  INTEGER NOT NULL DEFAULT 0,  -- 持株会社（単体の従業員が少なく年収が高く出やすい）
  period_end  TEXT,
  avg_salary  INTEGER,                   -- 平均年間給与（円）
  avg_age     REAL,
  avg_tenure  REAL,
  employees   INTEGER
);
CREATE INDEX IF NOT EXISTS idx_company_industry ON company_latest(industry, avg_salary);

-- ⑦ 評価の結果（質問と正解の一覧で測った点数。画面の「評価」タブの履歴）
CREATE TABLE IF NOT EXISTS eval_runs (
  eval_id  INTEGER PRIMARY KEY AUTOINCREMENT,
  at       TEXT NOT NULL,
  kind     TEXT NOT NULL,                -- retrieval（検索の当たり）/ answer（答えの正しさ）
  config   TEXT NOT NULL,                -- 測った設定（JSON）
  summary  TEXT NOT NULL,                -- 点数のまとめ（JSON）
  items    TEXT NOT NULL,                -- 質問ごとの結果（JSON）
  note     TEXT
);

