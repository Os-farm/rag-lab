// Shared types and helpers (public excerpt: no LLM client, no keys)
export interface Env {
  DB: D1Database;
  VEC: VectorizeIndex;
  AI: Ai;
}

export const EMBED_MODEL = "@cf/baai/bge-m3"; // 多言語の埋め込み。1024次元
export const EMBED_DIMS = 1024;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// 埋め込み（文 → 1024個の数字）。Workers AI
export async function embed(env: Env, texts: string[]): Promise<number[][]> {
  const res = (await env.AI.run(EMBED_MODEL as any, { text: texts } as any)) as any;
  const vecs: number[][] = res?.data ?? res?.response;
  if (!Array.isArray(vecs) || vecs.length !== texts.length) throw new Error("埋め込みの結果の形が想定と違います: " + JSON.stringify(res).slice(0, 200));
  return vecs;
}
