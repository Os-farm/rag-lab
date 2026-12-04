// Retrieval pipeline (public excerpt). Ingest -> chunk -> embed -> Vectorize + D1 FTS5 -> hybrid search (RRF) -> rerank, with metadata and permission filters.
// The parts that call the Claude API (answer generation, LLM rerank, contextual chunks, query rewriting loop) are not included in this repository.
import { chunkDocument, type ChunkSettings, type Strategy } from "./chunk";
import { Env, HttpError, embed, EMBED_DIMS, EMBED_MODEL } from "./lib";

// ================= 取り込み（索引づくり） =================

// 索引に入れる文書の範囲（固定の条件だけ。外からSQLは受け取らない）
export const COLLECTIONS: Record<string, string> = {
  ga4kb: "collection = 'ga4kb'",
  articles: "collection = 'articles'",
  // 「足し続けると悪くなる」実験: 正しいナレッジ15本＋散らかったノート（古い手順書・写し・会議メモ）
  ga4kb_noise: "collection IN ('ga4kb', 'ga4noise')",
  // 整理したあと: 古い・重複・反映済みのメモ（tags に cleanup:delete）を外し、残すべき新しい文書だけ足す
  ga4kb_clean: "(collection = 'ga4kb' OR (collection = 'ga4noise' AND tags NOT LIKE '%cleanup:delete%'))",
};

export async function createRun(env: Env, body: any) {
  const collection = COLLECTIONS[body.collection] ? String(body.collection) : "ga4kb";
  const strategy: Strategy = body.strategy === "fixed" ? "fixed" : "heading";
  const size = clamp(Number(body.size) || 500, 100, 3000);
  const overlap = clamp(Number(body.overlap) || 0, 0, Math.floor(size / 2));
  const withHeader = body.with_header === false ? 0 : 1;
  const contextual = 0; // 公開版では「文脈つきチャンク」（LLMで文脈を書かせる処理）を外している
  const total = await env.DB.prepare(`SELECT COUNT(*) AS n FROM documents WHERE ${COLLECTIONS[collection]}`).first<{ n: number }>();
  const r = await env.DB.prepare(
    "INSERT INTO runs (collection, strategy, size, overlap, with_header, docs_total, note, contextual) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING run_id",
  )
    .bind(collection, strategy, size, overlap, withHeader, total?.n ?? 0, String(body.note ?? "").slice(0, 200), contextual)
    .first<{ run_id: number }>();
  return { run_id: r!.run_id, docs_total: total?.n ?? 0 };
}

// 文書を何本かずつ取り込む（1回の呼び出しで全部やると時間切れになるので、画面から繰り返し呼ぶ）
export async function ingestStep(env: Env, runId: number, body: any) {
  const run = await getRun(env, runId);
  const limit = clamp(Number(body.limit) || (run.collection === "articles" ? 3 : run.contextual ? 4 : 8), 1, 10);
  const docs = await env.DB.prepare(`SELECT doc_id, title, doc_type, status, updated, body, audience FROM documents WHERE ${COLLECTIONS[run.collection] ?? "0"} ORDER BY doc_id LIMIT ? OFFSET ?`)
    .bind(limit, run.docs_done)
    .all<{ doc_id: string; title: string; doc_type: string; status: string; updated: string | null; body: string; audience: string }>();
  if (!docs.results.length) return { done: true, docs_done: run.docs_done, docs_total: run.docs_total, chunks: run.chunks, log: [] };

  const settings: ChunkSettings = { strategy: run.strategy as Strategy, size: run.size, overlap: run.overlap, withHeader: !!run.with_header };
  const rows: { id: string; doc: (typeof docs.results)[number]; c: ReturnType<typeof chunkDocument>[number]; context?: string }[] = [];
  const log: string[] = [];
  for (const [i, doc] of docs.results.entries()) {
    const cs = chunkDocument(doc.title, doc.body, settings);
    // 公開版では「文脈つきチャンク」（LLMに各チャンクの文脈を書かせて埋め込む文の頭に足す処理）を外している
    log.push(`${doc.title.slice(0, 40)} … ${doc.body.length.toLocaleString()}字 → ${cs.length}チャンク`);
    cs.forEach((c) => {
      rows.push({ id: `r${runId}-${run.docs_done + i}-${c.chunkNo}`, doc, c });
    });
  }

  // 1) 埋め込み（32件ずつ）
  const t0 = Date.now();
  const vectors: VectorizeVector[] = [];
  for (let i = 0; i < rows.length; i += 32) {
    const part = rows.slice(i, i + 32);
    const vecs = await embed(env, part.map((r) => r.c.embedText));
    part.forEach((r, j) =>
      vectors.push({
        id: r.id,
        values: vecs[j],
        namespace: `run-${runId}`,
        metadata: { doc_id: r.doc.doc_id, doc_type: r.doc.doc_type, status: r.doc.status, updated: ymd(r.doc.updated), audience: r.doc.audience ?? "all" },
      }),
    );
  }
  const tEmbed = Date.now() - t0;

  // 2) Vectorize に入れる
  if (vectors.length) await env.VEC.upsert(vectors);

  // 3) D1 にチャンクの本文と全文検索の索引を入れる
  const stmts: D1PreparedStatement[] = [];
  for (const r of rows) {
    stmts.push(
      env.DB.prepare("INSERT OR REPLACE INTO chunks (chunk_id, run_id, doc_id, chunk_no, heading, start_char, end_char, text, embed_text) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(
        r.id, runId, r.doc.doc_id, r.c.chunkNo, r.c.heading, r.c.start, r.c.end, r.c.text, r.c.embedText,
      ),
    );
    // 全文検索の索引にも文脈の文を入れる（文脈つきBM25）。表示や回答に使う本文（chunks.text）はそのまま
    stmts.push(env.DB.prepare("INSERT INTO chunks_fts (rowid, text) SELECT rowid_, ? FROM chunks WHERE chunk_id = ?").bind(r.context ? `${r.context}\n${r.c.text}` : r.c.text, r.id));
  }
  stmts.push(env.DB.prepare("UPDATE runs SET docs_done = docs_done + ?, chunks = chunks + ? WHERE run_id = ?").bind(docs.results.length, rows.length, runId));
  for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90));

  const docsDone = run.docs_done + docs.results.length;
  return { done: docsDone >= run.docs_total, docs_done: docsDone, docs_total: run.docs_total, chunks: run.chunks + rows.length, embed_ms: tEmbed, log };
}

export async function getRun(env: Env, runId: number) {
  const run = await env.DB.prepare("SELECT * FROM runs WHERE run_id = ?").bind(runId).first<any>();
  if (!run) throw new HttpError(404, `設定 ${runId} がありません。`);
  return run;
}

// ================= 検索 =================

export interface SearchOptions {
  question: string;
  runId: number;
  topK: number;
  mode: "vector" | "keyword" | "hybrid";
  docType?: string;
  currentOnly?: boolean; // 旧版（deprecated）の文書を除く
  updatedAfter?: string; // YYYY-MM-DD 以降に更新された文書だけ
  role?: Role; // 誰として探すか（見てよい文書だけを返す）
  perm?: "pre" | "post"; // pre=探す前に絞る（定石） / post=探したあとで消す（よくある失敗の再現）
  rerank?: "bge"; // 多めに拾ってから並べ直す（bge=Workers AIの専用モデル。LLMでの並べ直しは公開版では外している）
}

export const RERANK_POOL = 20;

// 権限: 役割ごとに見てよい文書の audience
export type Role = "all" | "analyst" | "manager";
export const ALLOWED: Record<Role, string[]> = { all: ["all"], analyst: ["all", "analyst"], manager: ["all", "analyst", "manager"] };
export function roleOpt(v: unknown): Role | undefined {
  return v === "all" || v === "analyst" || v === "manager" ? v : undefined;
} // 並べ直すときに最初に拾う件数

export interface Hit {
  chunk_id: string;
  rank: number;
  score: number;
  doc_id: string;
  title: string;
  doc_type: string;
  owner: string | null;
  updated: string | null;
  status: string;
  url: string | null;
  audience: string;
  heading: string | null;
  text: string;
  from: string[]; // どの検索で見つかったか
}

export async function search(env: Env, o: SearchOptions) {
  const run = await getRun(env, o.runId);
  const topK = clamp(o.topK || 5, 1, 20);
  const steps: any = { run, options: { ...o, topK } };
  // 並べ直すときは、最初の検索で多めに拾う（拾っていないものは並べ直せない）
  const poolK = o.rerank ? Math.max(RERANK_POOL, topK) : topK;

  // メタデータでの絞り込み（Vectorize の filter と SQL の WHERE の両方に同じ条件を入れる）
  const filter: VectorizeVectorMetadataFilter = {};
  const where: string[] = ["c.run_id = ?"];
  const params: unknown[] = [o.runId];
  if (o.docType) {
    filter.doc_type = o.docType;
    where.push("d.doc_type = ?");
    params.push(o.docType);
  }
  if (o.currentOnly) {
    filter.status = "current";
    where.push("d.status = 'current'");
  }
  if (o.updatedAfter) {
    filter.updated = { $gte: ymd(o.updatedAfter) };
    where.push("d.updated >= ?");
    params.push(o.updatedAfter);
  }
  // 権限（探す前に絞る）: Vectorize の filter と SQL の WHERE の両方に「見てよい audience」を入れる
  if (o.role && o.perm !== "post") {
    filter.audience = { $in: ALLOWED[o.role] };
    where.push(`d.audience IN (${ALLOWED[o.role].map(() => "?").join(",")})`);
    params.push(...ALLOWED[o.role]);
  }
  steps.filter = filter;

  let vectorHits: { id: string; score: number }[] = [];
  let keywordHits: { id: string; score: number }[] = [];

  if (o.mode !== "keyword") {
    const t0 = Date.now();
    const [qv] = await embed(env, [o.question]);
    const t1 = Date.now();
    const res = await env.VEC.query(qv, { topK: poolK, namespace: `run-${o.runId}`, filter: Object.keys(filter).length ? filter : undefined, returnMetadata: "all" });
    const t2 = Date.now();
    vectorHits = res.matches.map((m) => ({ id: m.id, score: m.score }));
    steps.embedding = { model: EMBED_MODEL, dims: qv.length, head: qv.slice(0, 8).map((x) => Number(x.toFixed(4))), ms: t1 - t0 };
    steps.vector = { ms: t2 - t1, namespace: `run-${o.runId}`, hits: vectorHits };
  }

  if (o.mode !== "vector") {
    const match = ftsQuery(o.question);
    const sql = `SELECT c.chunk_id AS id, bm25(chunks_fts) AS score
  FROM chunks_fts JOIN chunks c ON c.rowid_ = chunks_fts.rowid JOIN documents d ON d.doc_id = c.doc_id
  WHERE chunks_fts MATCH ? AND ${where.join(" AND ")}
  ORDER BY score LIMIT ?`;
    const t0 = Date.now();
    let rows: { id: string; score: number }[] = [];
    let error: string | undefined;
    if (match) {
      try {
        rows = (await env.DB.prepare(sql).bind(match, ...params, poolK).all<{ id: string; score: number }>()).results;
      } catch (e: any) {
        error = String(e?.message ?? e);
      }
    }
    // bm25 は小さいほど良いので、見やすいように符号を変える
    keywordHits = rows.map((r) => ({ id: r.id, score: -r.score }));
    steps.keyword = { ms: Date.now() - t0, match: match || "（3文字以上の語がないので検索しなかった）", sql, hits: keywordHits, error };
  }

  // ハイブリッド: 2つの順位を RRF（Reciprocal Rank Fusion）で合わせる。点数の単位が違っても順位なら合わせられる
  let merged: { id: string; score: number; from: string[] }[];
  if (o.mode === "hybrid") {
    const m = new Map<string, { id: string; score: number; from: string[] }>();
    const add = (hits: { id: string }[], name: string) =>
      hits.forEach((h, i) => {
        const e = m.get(h.id) ?? { id: h.id, score: 0, from: [] };
        e.score += 1 / (60 + i + 1);
        e.from.push(`${name}${i + 1}位`);
        m.set(h.id, e);
      });
    add(vectorHits, "ベクトル");
    add(keywordHits, "キーワード");
    merged = [...m.values()].sort((a, b) => b.score - a.score).slice(0, poolK);
  } else {
    const src = o.mode === "vector" ? vectorHits : keywordHits;
    merged = src.map((h, i) => ({ ...h, from: [`${o.mode === "vector" ? "ベクトル" : "キーワード"}${i + 1}位`] }));
  }

  let hits = await loadHits(env, merged);
  // 権限（探したあとで消す）: 上位から見てはいけないものを消すだけなので、残りが少なくなったり空になったりする
  if (o.role && o.perm === "post") {
    const top = hits.slice(0, topK);
    hits = top.filter((h) => ALLOWED[o.role!].includes(h.audience));
    steps.perm_post = { removed: top.length - hits.length };
  }
  if (o.rerank && hits.length > 1) {
    const t0 = Date.now();
    const before = hits.map((h) => ({ chunk_id: h.chunk_id, title: h.title, heading: h.heading, doc_id: h.doc_id }));
    const r = await rerankBge(env, o.question, hits);
    hits = r.order.slice(0, topK).map((idx, i) => ({ ...hits[idx], rank: i + 1, score: r.scores[idx], from: [...hits[idx].from, `並べ直す前${idx + 1}位`] }));
    steps.rerank = { model: r.model, pool: before.length, before, after: r.order.map((i) => i + 1), ms: Date.now() - t0, usd: r.usd };
  } else hits = hits.slice(0, topK);
  steps.hits = hits;
  return steps;
}

async function loadHits(env: Env, merged: { id: string; score: number; from: string[] }[]): Promise<Hit[]> {
  if (!merged.length) return [];
  const rows = await env.DB.prepare(
    `SELECT c.chunk_id, c.doc_id, c.heading, c.text, d.title, d.doc_type, d.owner, d.updated, d.status, d.url, d.audience
       FROM chunks c JOIN documents d ON d.doc_id = c.doc_id WHERE c.chunk_id IN (${merged.map(() => "?").join(",")})`,
  )
    .bind(...merged.map((m) => m.id))
    .all<any>();
  const byId = new Map(rows.results.map((r: any) => [r.chunk_id, r]));
  return merged
    .filter((m) => byId.has(m.id))
    .map((m, i) => ({ ...(byId.get(m.id) as any), rank: i + 1, score: m.score, from: m.from }));
}

// ---- 並べ直し（リランキング） ----
// 埋め込みは「質問」と「文書」を別々に数字にして近さを見るだけ。並べ直しは、質問と文書を1組ずつ一緒に読んで「答えになっているか」を点数にする。遅いが正確なので、候補を絞ってから使う
const RERANK_MODEL = "@cf/baai/bge-reranker-base";
function rerankText(h: Hit) {
  return `${h.status === "deprecated" ? "【旧版】" : ""}${h.title}${h.heading ? " ＞ " + h.heading : ""}\n${h.text}`.slice(0, 1500);
}
async function rerankBge(env: Env, question: string, hits: Hit[]) {
  const res: any = await env.AI.run(RERANK_MODEL as any, { query: question, contexts: hits.map((h) => ({ text: rerankText(h) })), top_k: hits.length } as any);
  const list: { id: number; score: number }[] = res?.response ?? [];
  const scores = hits.map(() => -Infinity);
  for (const x of list) scores[x.id] = x.score;
  const order = hits.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
  return { model: RERANK_MODEL, order, scores, usd: 0 };
}
// 質問から全文検索の条件を作る。trigram は3文字以上の語でしか引けないので、助詞や記号で区切って3文字以上の語を OR でつなぐ
export function ftsQuery(q: string): string {
  const parts = q
    .replace(/[?？!！、。,.「」『』（）()【】\s・：:]/g, " ")
    .split(/ |(?:について|とは|ですか|ますか|には|では|から|まで|って|は|が|を|に|で|と|の|も|か|や|へ)/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
  const uniq = [...new Set(parts)].slice(0, 8);
  return uniq.map((s) => `"${s.replace(/"/g, "")}"`).join(" OR ");
}

// ================= 小さな道具 =================

export function rerankOpt(v: unknown): "bge" | undefined {
  return v === "bge" || v === true ? "bge" : undefined;
}

export function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function ymd(d: string | null | undefined): number {
  const s = String(d ?? "").replace(/-/g, "").slice(0, 8);
  return /^\d{8}$/.test(s) ? Number(s) : 0;
}

export { EMBED_DIMS };
