import type { IpoRecord } from './types';
import { addDays } from './dates';
import { returnOf } from './format';

/** KRX 지수 종가: 시장 → 날짜(YYYY-MM-DD) → 종가. latest 는 가장 최근 거래일 */
export interface IndexData { latest?: string; KOSPI: Record<string, number>; KOSDAQ: Record<string, number> }
export const INDEX_LABEL = { KOSPI: '코스피', KOSDAQ: '코스닥' } as const;

/** 상장폐지되거나 거래가 멈춘 지 2주가 넘은 회사의 마지막 거래일. 거래 중이면 undefined */
export const stoppedOn = (r: IpoRecord, latest?: string): string | undefined => { const d = r.prices.latestDate; return d && latest && d < addDays(latest, -14) ? d : undefined; };

/** 상장일 종가 대비 최근 거래일(거래가 멈춘 회사는 마지막 거래일) 종가로 본 같은 시장 지수 수익률 */
export function indexReturn(r: IpoRecord, idx?: IndexData): number | undefined {
  if (!idx?.latest || !r.dates.listing || (r.market !== 'KOSPI' && r.market !== 'KOSDAQ')) return undefined;
  const base = idx[r.market][r.dates.listing], end = idx[r.market][stoppedOn(r, idx.latest) ?? idx.latest];
  return base && end ? end / base - 1 : undefined;
}

export interface BenchRow { year: number; n: number; avgStock: number | null; avgIndex: number | null; excess: number | null }

/** 상장 연도별: 공모가 대비 현재 수익률과 같은 기간 지수 수익률 평균 (둘 다 있는 일반 상장만) */
export function benchmarkByYear(records: IpoRecord[], idx: IndexData | undefined, today: string): BenchRow[] {
  const byYear = new Map<number, { s: number[]; i: number[] }>();
  for (const r of records) {
    if (r.listingType !== 'general' || !r.dates.listing || r.dates.listing > today) continue;
    const s = returnOf(r, r.prices.latest), i = indexReturn(r, idx);
    if (s == null || !Number.isFinite(s) || i == null) continue;
    const y = Number(r.dates.listing.slice(0, 4));
    const b = byYear.get(y) ?? { s: [], i: [] }; b.s.push(s); b.i.push(i); byYear.set(y, b);
  }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  return [...byYear].sort((a, b) => b[0] - a[0]).map(([year, { s, i }]) => {
    const avgStock = avg(s), avgIndex = avg(i);
    return { year, n: s.length, avgStock, avgIndex, excess: avgStock != null && avgIndex != null ? avgStock - avgIndex : null };
  });
}
