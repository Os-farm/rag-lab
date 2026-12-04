// チャンク分け（文書を検索の単位に切る）
// fixed  : 決まった文字数で切る。区切りが見出しの途中に来ることもある
// heading: 見出し（## ）ごとに切る。長すぎる節だけ文字数で切り直す

export type Strategy = "fixed" | "heading";

export interface ChunkSettings {
  strategy: Strategy;
  size: number; // 1チャンクの最大文字数
  overlap: number; // 前のチャンクと重ねる文字数
  withHeader: boolean; // 埋め込む文の頭に「文書名 ＞ 見出し」を付ける
}

export interface Chunk {
  chunkNo: number;
  heading: string;
  start: number; // 本文の何文字目から（0始まり）
  end: number; // 何文字目まで（含まない）
  text: string;
  embedText: string;
}

interface Section {
  heading: string;
  start: number;
  end: number;
}

// 本文を見出しで区切る（見出しの行も節に含める）
function sections(body: string): Section[] {
  const out: Section[] = [];
  const re = /^## (.+)$/gm;
  let m: RegExpExecArray | null;
  let lastStart = 0;
  let lastHeading = "";
  while ((m = re.exec(body))) {
    if (m.index > lastStart && body.slice(lastStart, m.index).trim()) {
      out.push({ heading: lastHeading, start: lastStart, end: m.index });
    }
    lastStart = m.index;
    lastHeading = m[1].trim();
  }
  if (body.slice(lastStart).trim()) out.push({ heading: lastHeading, start: lastStart, end: body.length });
  return out;
}

// その位置にある見出し
function headingAt(secs: Section[], pos: number): string {
  let h = "";
  for (const s of secs) if (s.start <= pos) h = s.heading;
  return h;
}

// [from, to) を size 文字ずつ、overlap 文字重ねて切る。なるべく文の終わり（。や改行）で切る
function windows(body: string, from: number, to: number, size: number, overlap: number): [number, number][] {
  const out: [number, number][] = [];
  let start = from;
  while (start < to) {
    let end = Math.min(start + size, to);
    if (end < to) {
      // 後ろ2割の中で一番後ろの「。」か改行で切る
      const minEnd = start + Math.floor(size * 0.8);
      for (let i = end; i > minEnd; i--) {
        const c = body[i - 1];
        if (c === "。" || c === "\n") {
          end = i;
          break;
        }
      }
    }
    out.push([start, end]);
    if (end >= to) break;
    start = Math.max(end - overlap, start + 1);
  }
  return out;
}

export function chunkDocument(title: string, body: string, s: ChunkSettings): Chunk[] {
  const secs = sections(body);
  const spans: [number, number][] = [];
  if (s.strategy === "fixed") {
    spans.push(...windows(body, 0, body.length, s.size, s.overlap));
  } else {
    for (const sec of secs) {
      if (sec.end - sec.start <= s.size) spans.push([sec.start, sec.end]);
      else spans.push(...windows(body, sec.start, sec.end, s.size, s.overlap));
    }
  }
  const chunks: Chunk[] = [];
  for (const [start, end] of spans) {
    const text = body.slice(start, end).trim();
    if (text.length < 20) continue; // 見出しだけ、などの短すぎるかけらは捨てる
    const heading = headingAt(secs, start);
    const header = heading ? `${title} ＞ ${heading}` : title;
    chunks.push({
      chunkNo: chunks.length,
      heading,
      start,
      end,
      text,
      embedText: s.withHeader ? `${header}\n${text}` : text,
    });
  }
  return chunks;
}
