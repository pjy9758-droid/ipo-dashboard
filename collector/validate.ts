import type { IpoRecord } from '../src/lib/types';

/** 수집 결과가 이상하면 throw. 이전 데이터를 덮어쓰지 않게 하는 마지막 관문 */
export function validateRecords(next: IpoRecord[], prev: IpoRecord[]): void {
  if (next.length === 0 && prev.length > 0) throw new Error(`validation: 0 records (previous ${prev.length})`);
  if (next.length < prev.length * 0.8) throw new Error(`validation: records shrank ${prev.length} → ${next.length}`);
  const seen = new Set<string>();
  for (const r of next) {
    if (seen.has(r.id)) throw new Error(`validation: duplicate id ${r.id}`);
    seen.add(r.id);
  }
}
