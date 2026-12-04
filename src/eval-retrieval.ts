// 評価: 「質問と正解」の一覧で、検索と回答がどれだけ合っているかを数える
// 検索の評価（無料）: 正しい文書を上位k件に拾えたか（ヒット率・MRR・再現率）
// （回答の評価＝LLMによる採点は公開版には含めていない。結果だけ README に載せている）
import QSET from "../eval/questions.json";
import { Env, HttpError } from "./lib";
import { search, clamp, rerankOpt, roleOpt, ALLOWED } from "./retrieval";

export interface EvalQuestion {
  id: string;
  kind: "knowledge" | "number" | "mixed" | "none";
  q: string;
  docs?: string[];
  avoid?: string[];
  tools?: string[];
  points: string[];
}
export const QUESTIONS: EvalQuestion[] = (QSET as any).questions;

function pick(ids: unknown, filter: (q: EvalQuestion) => boolean): EvalQuestion[] {
  const want = Array.isArray(ids) ? new Set(ids.map(String)) : null;
  const qs = QUESTIONS.filter((q) => filter(q) && (!want || want.has(q.id)));
  if (!qs.length) throw new HttpError(400, "評価する質問がありません。");
  if (qs.length > 10) throw new HttpError(400, "1回に送れる質問は10問までです（画面が小分けにして送ります）。");
  return qs;
}

// ---------- 検索の評価（無料） ----------
export async function evalRetrieval(env: Env, body: any) {
  const runId = Number(body.run);
  if (!runId) throw new HttpError(400, "索引を選んでください。");
  const topK = clamp(Number(body.top_k) || 5, 1, 20);
  const mode = (["vector", "keyword", "hybrid"].includes(body.mode) ? body.mode : "vector") as "vector" | "keyword" | "hybrid";
  const qs = pick(body.ids, (q) => !!q.docs?.length);
  const role = roleOpt(body.role);
  const perm = body.perm === "post" ? "post" : "pre";
  // 権限の評価: 正解の文書のうち、その役割が見てよいものだけを「正解」とする
  const aud = new Map<string, string>();
  if (role) for (const r of (await env.DB.prepare("SELECT doc_id, audience FROM documents WHERE collection = 'ga4kb'").all<{ doc_id: string; audience: string }>()).results) aud.set(r.doc_id, r.audience);
  const items = [];
  for (const q of qs) {
    const s = await search(env, { question: q.q, runId, topK, mode, currentOnly: !!body.current_only, rerank: rerankOpt(body.rerank), role, perm });
    const expected = role ? q.docs!.filter((d) => ALLOWED[role].includes(aud.get(d) ?? "all")) : q.docs!;
    const leaked = role ? s.hits.filter((h: any) => !ALLOWED[role].includes(h.audience)).length : 0;
    // チャンク単位の順位を「文書単位の順位」にする（同じ文書のチャンクが続いたら1つと数える）
    const docs: string[] = [];
    for (const h of s.hits) if (!docs.includes(h.doc_id)) docs.push(h.doc_id);
    const firstRank = docs.findIndex((d) => expected.includes(d)) + 1 || null;
    const found = expected.filter((d) => docs.includes(d));
    const avoidTop1 = !!q.avoid?.length && q.avoid.includes(docs[0]);
    items.push({
      id: q.id, q: q.q, expected, got: docs, first_rank: firstRank, recall: expected.length ? found.length / expected.length : null, avoid_top1: avoidTop1,
      restricted: expected.length === 0, // この役割には正解の文書が見えない質問
      leaked, returned: s.hits.length,
    });
  }
  return { items };
}

export function summarizeRetrieval(all: any[]) {
  const items = all.filter((x) => !x.restricted);
  const n = items.length || 1;
  return {
    questions: items.length,
    restricted: all.length - items.length, // 正解の文書が見えない質問（権限の評価のとき）
    leaked_chunks: all.reduce((s, x) => s + (x.leaked ?? 0), 0), // 見てはいけない文書のチャンクを返した数（0であるべき）
    avg_returned: all.reduce((s, x) => s + (x.returned ?? 0), 0) / (all.length || 1), // 1問で返した件数の平均（後で消すと減る）
    hit_rate: items.filter((x) => x.first_rank).length / n, // 正しい文書が上位k件に1つでも入った割合
    top1_rate: items.filter((x) => x.first_rank === 1).length / n, // 1位が正しい文書だった割合
    mrr: items.reduce((s, x) => s + (x.first_rank ? 1 / x.first_rank : 0), 0) / n, // 平均逆順位（1位=1、2位=0.5…）
    recall: items.reduce((s, x) => s + (x.recall ?? 0), 0) / n, // 正しい文書が複数あるとき、何割拾えたか
    avoid_top1: items.filter((x) => x.avoid_top1).length, // 旧版が1位に来てしまった数
  };
}

