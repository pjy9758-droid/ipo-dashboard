import type { Allotment, BidMix, IpoRecord } from './types';
import { daysBetween } from './dates';

type Share = [shares: number, pct: number];
/** 상장이 끝난 회사의 마지막 값. 증권발행실적보고서와, 발행조건확정 뒤에 또 나온 정정에서 읽는다 (data/final-terms.json) */
export interface FinalTerms {
  /** 읽은 문서: 발행실적보고서, 확정 뒤 정정, 수요예측일을 다시 본 신고서 */
  i?: string; l?: string; k?: string;
  a?: { employee?: Share; institution?: Share; retail?: Share };
  /** 청약 시작·끝, 납입일, 인수기관별 [이름, 수량, 금액] */
  s?: [string, string]; p?: string; u?: [string, number, number][];
  ic?: number; lock?: number; bids?: BidMix;
  /** 희망공모가, 수요예측 시작·끝 */
  b?: [number, number]; d?: [string, string];
  /** 신고서에서 다시 읽은 배정과 그때 본 문서들 (처음 읽을 때 일반이나 기관 몫이 빠졌던 곳) */
  g?: Allotment; q?: string;
}
export type FinalFile = Record<string, FinalTerms>;

/** 배정 비율의 합이 100%에 못 미친다: 한 몫을 빠뜨리고 읽었다 */
export const shortAllotment = (a?: Allotment): boolean => !!a && [a.employee, a.institution, a.retail].reduce((t, g) => t + (g?.pct[1] ?? 0), 0) < 95;

/** 보고서에도 연도 오타가 있다: 상장일 앞 60일 안의 날짜만 믿는다 */
const near = (listing: string | undefined, ...ds: string[]) => !!listing && ds.every((d, i) => { const g = daysBetween(d, listing); return g >= 0 && g <= 60 && (!i || d >= ds[i - 1]); });

export function applyFinal(records: IpoRecord[], file: FinalFile): IpoRecord[] {
  return records.map(r => {
    const f = file[r.id];
    if (!f) return r;
    const dates = { ...r.dates }, offer = { ...r.offer }, results = { ...r.results }, li = dates.listing;
    // 보고서의 주식수에 오타가 있으면(1,000배, 자리 바뀜) 비율로 다시 센다
    const count = (n: number, pct: number) => (offer.shares && Math.abs(n / offer.shares * 100 - pct) > 1 ? Math.round(offer.shares * pct / 100) : n);
    if (f.a) offer.allotment = Object.fromEntries(Object.entries(f.a).map(([k, [n, pct]]) => [k, { pct: [pct, pct], shares: [count(n, pct), count(n, pct)] }])) as Allotment;
    else if (f.g && shortAllotment(offer.allotment)) offer.allotment = f.g;
    if (f.s && near(li, ...f.s)) [dates.subscriptionStart, dates.subscriptionEnd] = f.s;
    if (f.p && near(li, f.p)) dates.payment = f.p;
    if (f.d && near(li, ...f.d)) [dates.demandForecastStart, dates.demandForecastEnd] = f.d;
    if (f.b) [offer.priceBandLow, offer.priceBandHigh] = f.b;
    if (f.ic) results.institutionalCompetition = f.ic;
    if (f.lock !== undefined) results.lockupRatio = f.lock;
    if (f.bids) results.bids = f.bids;
    return { ...r, dates, offer, results };
  });
}
