import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import { latestFull, settle, stale } from './sources/final-terms';

type Item = [string, string, ...string[]];
const json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
/** 회사별 DART 공시 목록 (public/disclosures). 아직 없으면 빈 목록 */
export const itemsOf = (id: string): Item[] => (existsSync(`public/disclosures/${id}.json`) ? json(`public/disclosures/${id}.json`).items : []);
const DIR = 'data/read-docs';   // 자료 종류마다 파일 하나 (함께 돌아도 서로 덮어쓰지 않게)
const readOf = (kind: string): Record<string, string> => (existsSync(`${DIR}/${kind}.json`) ? json(`${DIR}/${kind}.json`) : {});

/** 수집기가 처음 신고서가 아니라 마지막 전체 문서를 읽게 한다. 어느 문서로 읽었는지는 data/read-docs 에 적어, 새 정정본이 나온 회사만 다시 읽는다 */
export function finalDocs(records: IpoRecord[], first: Map<string, string>, today: string) {
  const last = new Map<string, string>(), byCorp = new Map(first);
  for (const r of records) {
    const f = r.corpCode && first.get(r.corpCode);
    if (!f) continue;
    const from = `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6, 8)}`;
    if (r.dates.listing && r.dates.listing < from) continue;   // 이 신고서는 다른 공모의 것
    const no = latestFull(itemsOf(r.id), from, r.dates.listing ?? today) ?? f;
    last.set(r.id, no); byCorp.set(r.corpCode!, no);
  }
  const got = new Set<string>();
  return {
    of: (corp: string) => byCorp.get(corp),
    saw: (no: string) => { got.add(no); },
    stale: <T>(kind: string, byId: Record<string, T>) => stale(byId, readOf(kind), last),
    settle: <T>(kind: string, before: Record<string, T>, after: Record<string, T>) => {
      const read = readOf(kind), out = settle(before, after, read, last, got);
      mkdirSync(DIR, { recursive: true });
      writeFileSync(`${DIR}/${kind}.json`, JSON.stringify(Object.fromEntries(Object.entries(read).sort(([a], [b]) => a.localeCompare(b)))) + '\n');
      return out;
    },
  };
}
