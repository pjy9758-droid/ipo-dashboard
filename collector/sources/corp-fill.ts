/** DART 공모 목록에서 짝을 못 지은 옛 상장사의 고유번호와 첫 증권신고서 (collector/corp-fill.json, 기록 id별) */
import { existsSync, readFileSync } from 'node:fs';
import type { DartOffering } from './types';

export type CorpFill = Record<string, { corpCode: string; rceptNo: string }>;

export function loadCorpFill(path = 'collector/corp-fill.json'): CorpFill {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}

/** 고유번호 → 첫 증권신고서 접수번호. DART 공모 목록이 먼저, 없으면 보충 목록 */
export function firstFilings(dart: Pick<DartOffering, 'corpCode' | 'rceptNo'>[], fill: CorpFill = {}): Map<string, string> {
  const m = new Map<string, string>();
  for (const f of Object.values(fill)) m.set(f.corpCode, f.rceptNo);
  for (const d of dart) m.set(d.corpCode, d.rceptNo);
  return m;
}

/** 고유번호가 없는 기록에 보충 고유번호를 붙인다 (id와 이미 있는 고유번호는 그대로) */
export function withCorpFill<T extends { id: string; corpCode?: string }>(records: T[], fill: CorpFill): T[] {
  return records.map(r => !r.corpCode && fill[r.id] ? { ...r, corpCode: fill[r.id].corpCode } : r);
}
