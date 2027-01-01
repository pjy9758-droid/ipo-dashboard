import type { IpoRecord } from './types';

/** 확정 신고서에서 읽은 주당 평가가액(p), 희망가의 할인율(d, %), 바뀐 적용 배수(m). no는 접수번호 (data/valuations.json) */
export interface FinalValuation { no: string; p?: number; d?: [number, number]; m?: number }
export type ValuationFile = Record<string, FinalValuation>;

/** 먼저 읽은 신고서 값 위에 확정 신고서 값을 덮어쓴다: 정정으로 평가가액이나 배수가 바뀐 회사가 있다 */
export const applyValuations = (records: IpoRecord[], file: ValuationFile): IpoRecord[] => records.map(r => {
  const f = file[r.id], v = r.offer.valuation;
  if (!f || !v || (!f.p && !f.m)) return r;
  return { ...r, offer: { ...r.offer, valuation: { ...v, ...(f.p ? { perShare: f.p } : {}), ...(f.d ? { discount: f.d } : {}), ...(f.m ? { multiple: f.m } : {}) } } };
});
