// セマンティックレイヤー（指標の辞書から SQL を組み立てる道具）
// AI に生の表を見せて SQL を書かせると、それっぽい間違った数字を返すことがある。
// そこで「指標」と「切り口」の定義を先に決めておき、AI は名前を選ぶだけ。SQL は辞書から組み立てる。
// 辞書にない指標・使えない切り口を頼まれたら、数字を作らずに「出せない」と理由つきで返す（黙って間違えない）。
import DICT from "../semantic/metrics.json";
import { Env } from "./lib";

interface Source { table: string; expr: string; dims: string[] }
interface Metric { label: string; definition: string; doc?: string; filter?: string; valid_from?: string; notes?: string[]; unavailable?: string; sources?: Source[] }
const D = DICT as unknown as { dimensions: Record<string, { label: string; sql: string }>; metrics: Record<string, Metric>; filters: Record<string, string[]> };

export async function queryMetric(env: Env, input: any): Promise<{ forModel: string; trace: any }> {
  const name = String(input.metric ?? "");
  const m = D.metrics[name];
  if (!m) throw new Error(`指標「${name}」は辞書にありません。使える指標: ${Object.keys(D.metrics).join(", ")}。辞書にない数字は出せません。`);
  const meta = { metric: name, label: m.label, definition: m.definition, doc: m.doc ?? null, notes: m.notes ?? [] };
  if (m.unavailable) {
    return { forModel: JSON.stringify({ ...meta, error: "出せません: " + m.unavailable }), trace: { ...meta, unavailable: m.unavailable } };
  }
  const d = /^\d{4}-\d{2}-\d{2}$/;
  if (!d.test(input.start_date) || !d.test(input.end_date)) throw new Error("日付は YYYY-MM-DD で指定してください。");
  const dims: string[] = Array.isArray(input.group_by) ? input.group_by.map(String).slice(0, 2) : [];
  for (const g of dims) if (!D.dimensions[g]) throw new Error(`切り口「${g}」はありません。使える切り口: ${Object.keys(D.dimensions).join(", ")}`);
  const where: Record<string, string> = Object.fromEntries(Object.entries(input.where ?? {}).filter(([, v]) => v != null && v !== "").map(([k, v]) => [k, String(v)]));
  for (const [k, v] of Object.entries(where)) {
    if (!["channel", "page_type", "event_name"].includes(k)) throw new Error(`絞り込み「${k}」は使えません（channel / page_type / event_name だけ）。`);
    if (D.filters[k] && !D.filters[k].includes(v)) throw new Error(`${k} に「${v}」という値はありません。使える値: ${D.filters[k].join("、")}`);
  }
  // 切り口と絞り込みの両方を持っている表を選ぶ（例: 流入元で分けるなら ga4_source_daily）
  const need = [...dims, ...Object.keys(where)].filter((x) => !["date", "week", "month"].includes(x));
  const src = m.sources!.find((s) => need.every((n) => s.dims.includes(n)));
  if (!src) {
    const ok = [...new Set(m.sources!.flatMap((s) => s.dims))];
    throw new Error(`指標「${name}」は「${need.join("・")}」で分けたり絞ったりできません（${m.sources!.map((s) => s.dims.join("・")).join(" または ")} の組み合わせだけ）。使える切り口: ${ok.join(", ")}`);
  }
  const conds = ["date BETWEEN ? AND ?"];
  const params: unknown[] = [input.start_date, input.end_date];
  if (m.filter) conds.push(m.filter);
  for (const [k, v] of Object.entries(where)) {
    conds.push(`${k} = ?`);
    params.push(v);
  }
  const sel = dims.map((g) => `${D.dimensions[g].sql} AS ${g}`);
  const sql = `SELECT ${[...sel, `${src.expr} AS ${name}`].join(", ")}\n  FROM ${src.table}\n  WHERE ${conds.join(" AND ")}${dims.length ? `\n  GROUP BY ${dims.map((_, i) => i + 1).join(", ")} ORDER BY ${dims.map((_, i) => i + 1).join(", ")}` : ""}\n  LIMIT 200`;
  const rows = (await env.DB.prepare(sql).bind(...params).all()).results;
  const range = await env.DB.prepare(`SELECT MIN(date) AS a, MAX(date) AS b FROM ${src.table}`).first<{ a: string; b: string }>();
  const warnings: string[] = [];
  if (m.valid_from && input.start_date < m.valid_from) warnings.push(`この指標は ${m.valid_from} から測り始めました。それより前は0ではなく「測っていない」です。`);
  if (range?.b && input.end_date > range.b) warnings.push(`データは ${range.b} までです。それより後はありません。`);
  if (range?.a && input.start_date < range.a) warnings.push(`データは ${range.a} からです。`);
  const out = { ...meta, rows, warnings };
  return { forModel: JSON.stringify(out), trace: { ...meta, sql, params, rows, warnings, table: src.table } };
}

export function dictionary() {
  return D;
}
