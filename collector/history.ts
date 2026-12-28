/** 증권신고서 '회사의 연혁'에서 주요 사건만 골라 data/history.json 에 쌓는다 (DART 무료 API, AI 없음). 새 정정본이 나온 회사만 다시 읽는다 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import { firstFilings, loadCorpFill, withCorpFill } from './sources/corp-fill';
import { fetchDocument } from './sources/dart';
import { finalDocs } from './final-docs';
import { todayKst } from '../src/lib/dates';
import { readHistory, type HistoryEvent } from './sources/history';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 연혁 건너뜀'); process.exit(0); }
/** 읽는 규칙이 바뀌면 올린다: 다음 실행에서 처음부터 다시 읽는다 */
const V = 1, file = 'data/history.json', json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const fill = loadCorpFill(), recs = withCorpFill(json('data/ipo.json') as IpoRecord[], fill), docs = finalDocs(recs.filter(r => r.listingType === 'general'), firstFilings(json('data/raw.json').dart, fill), todayKst());
const prev: { v: number; byId: Record<string, HistoryEvent[]> } = existsSync(file) ? json(file) : { v: V, byId: {} };
const before = prev.v === V ? prev.byId : {}, read = docs.stale('history', before);
const todo = recs.flatMap(r => { const no = r.listingType === 'general' && !read[r.id] && r.corpCode ? docs.of(r.corpCode) : undefined; return no ? [{ id: r.id, name: r.name, no }] : []; })
  .slice(0, Number(process.env.HISTORY_LIMIT ?? 40));
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let x = todo.shift(); x; x = todo.shift()) try { const xml = await fetchDocument(x.no, KEY); docs.saw(x.no); if (xml) read[x.id] = readHistory(xml); } catch (e) { console.log(`연혁 ${x.name}: ${String(e).slice(0, 100)}`); }
}));
const byId = docs.settle('history', before, read);
writeFileSync(file, `{"v":${V},"byId":{\n${Object.entries(byId).sort(([a], [b]) => a.localeCompare(b)).map(([k, e]) => `${JSON.stringify(k)}:${JSON.stringify(e)}`).join(',\n')}\n}}\n`);
console.log(`회사 연혁: 읽은 곳 ${Object.keys(byId).length}, 주요 사건 있는 곳 ${Object.values(byId).filter(e => e.length).length}`);
