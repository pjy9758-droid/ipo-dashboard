/** 희망공모가 보충. 원문을 받지 못한 때에 빈 채로 저장된 옛 상장사의 범위를 신고서에서 다시 읽어 적었다 (collector/band-fill.json, 기록 id별).
 *  lo·hi: 마지막 정정까지 반영된 희망공모가, fin: 확정공모가(자료에 없는 곳만), r: 읽은 문서의 접수번호 */
import { existsSync, readFileSync } from 'node:fs';
import type { IpoRecord } from '../../src/lib/types';

export type BandFill = Record<string, { lo: number; hi: number; fin?: number; r: string }>;
export const loadBandFill = (path = 'collector/band-fill.json'): BandFill => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {});

/** 수집한 값이 늘 먼저다: 상단이 비었을 때만 범위를, 확정가가 비었을 때만 확정가를 넣는다 */
export function applyBandFill(records: IpoRecord[], fill: BandFill): IpoRecord[] {
  for (const r of records) {
    const f = fill[r.id];
    if (!f) continue;
    if (r.offer.priceBandHigh == null) { r.offer.priceBandLow = f.lo; r.offer.priceBandHigh = f.hi; }
    if (f.fin != null) r.offer.finalPrice ??= f.fin;
  }
  return records;
}
