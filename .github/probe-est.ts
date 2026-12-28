// 프로브: 추정 손익표가 마지막 문서에서 달라졌는지 (AI 없음)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { plain } from '../collector/sources/dart-terms';
import { fetchDocument } from '../collector/sources/dart';
import { estimateExcerpt } from '../collector/sources/estimates';
import { finalDocs } from '../collector/final-docs';
import type { IpoRecord } from '../src/lib/types';
const K = process.env.DART_API_KEY!, json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const recs = json('data/ipo.json') as IpoRecord[], by = json('data/estimates.json').byId as Record<string, { rcept?: string; none?: true }>;
const first = new Map((json('data/raw.json').dart as { corpCode: string; rceptNo: string }[]).map(d => [d.corpCode, d.rceptNo])), docs = finalDocs(recs, first, '2026-12-28');
const todo = recs.filter(r => r.corpCode && by[r.id]?.rcept && docs.of(r.corpCode) !== by[r.id].rcept), out: Record<string, unknown> = {};
const nums = (s: string | undefined) => (s ? (s.match(/\d[\d,.]*\d/g) ?? []) : undefined);
await Promise.all(Array.from({ length: 4 }, async () => { for (let r = todo.shift(); r; r = todo.shift()) try {
  const no = docs.of(r.corpCode!)!, [a, b] = [await fetchDocument(by[r.id].rcept!, K), await fetchDocument(no, K)].map(d => (d ? estimateExcerpt(plain(d).replace(/&cr;/g, ' ')) : undefined));
  const A = nums(a), B = nums(b), sb = new Set(B ?? []); out[r.id] = { n: r.name, no, a: a?.length, b: b?.length, same: !!A && !!B && A.join() === B.join(), miss: A?.filter(x => !sb.has(x)).length, of: A?.length, was: by[r.id], xb: b?.slice(0, 5000) };
} catch (e) { out[r.id] = { n: r.name, err: String(e).slice(0, 80) }; } }));
mkdirSync('out', { recursive: true }); writeFileSync('out/est.json', JSON.stringify(out)); console.log(Object.keys(out).length);
