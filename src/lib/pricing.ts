import type { IpoRecord } from './types';
import { returnOf } from './format';

export interface QuarterPricing {
  quarter: string; listed: number;
  /** 그 분기 상장 회사, 상장일 늦은 순 */
  records: IpoRecord[];
  band: { above: number; top: number; within: number; bottom: number; below: number };
  medianComp: number | null; compCount: number; medianRetail: number | null;
  firstDay: FirstDayMix;
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** 분기별 확정공모가 위치와 첫날 수익률 구간. 상장일 기준, 일반 상장만, 최근 n개 분기 */
export function quarterlyPricing(records: IpoRecord[], today: string, n = 8): QuarterPricing[] {
  return group(records, today, d => `${d.slice(0, 4)} ${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}Q`).slice(0, n);
}

/** 연도별(전체), 또는 고른 해의 분기별·월별. 최신이 먼저, 상장이 없는 기간은 뺀다 */
export function pricingGroups(records: IpoRecord[], today: string, unit: 'year' | 'quarter' | 'month', year = Number(today.slice(0, 4))): QuarterPricing[] {
  if (unit === 'year') return group(records, today, d => d.slice(0, 4));
  const inYear = records.filter(r => r.dates.listing?.startsWith(String(year)));
  return unit === 'quarter'
    ? group(inYear, today, d => `${d.slice(0, 4)} ${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}Q`)
    : group(inYear, today, d => `${d.slice(0, 4)}.${d.slice(5, 7)}`);
}

/** 오늘까지 상장한 회사(일반 상장만)를 key별로 묶어 확정가 위치·기관경쟁률·첫날 수익률을 센다 */
function group(records: IpoRecord[], today: string, keyOf: (listing: string) => string): QuarterPricing[] {
  const by = new Map<string, IpoRecord[]>();
  for (const r of records) {
    const d = r.dates.listing;
    if (!d || d > today || r.listingType !== 'general') continue;
    const k = keyOf(d);
    by.set(k, [...(by.get(k) ?? []), r]);
  }
  return [...by.keys()].sort().reverse().map(quarter => {
    const rs = by.get(quarter)!;
    const band = bandMix(rs);
    const firstDay = firstDayMix(rs);
    const comps = rs.map(r => r.results.institutionalCompetition).filter((x): x is number => x != null);
    const retail = rs.map(r => r.results.retailCompetition).filter((x): x is number => x != null);
    return { quarter, listed: rs.length, records: [...rs].sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!)), band, medianComp: median(comps), compCount: comps.length, medianRetail: median(retail), firstDay };
  });
}

export type FirstDayMix = { down: number; to50: number; to100: number; over100: number };
/** 첫날 종가 수익률 구간별 건수 */
export function firstDayMix(rs: IpoRecord[]): FirstDayMix {
  const m: FirstDayMix = { down: 0, to50: 0, to100: 0, over100: 0 };
  for (const r of rs) { const x = returnOf(r, r.prices.firstDayClose); if (x !== undefined) m[x < 0 ? 'down' : x < 0.5 ? 'to50' : x < 1 ? 'to100' : 'over100']++; }
  return m;
}

/** 기간 이름: '2026' → 2026년, '2026 4Q' → 26년 4분기, '2026.03' → 26년 3월 */
export function periodName(k: string): string {
  const y = `${k.slice(2, 4)}년`, q = /Q/.test(k) && k.slice(4).match(/\d/), m = k.match(/^\d{4}[.-](\d\d)$/);
  return q ? `${y} ${q[0]}분기` : m ? `${y} ${Number(m[1])}월` : `${k}년`;
}

export type BandMix = { above: number; top: number; within: number; bottom: number; below: number };
/** 확정공모가의 밴드 위치별 건수. 밴드나 확정가가 없는 회사는 세지 않는다 */
export function bandMix(rs: IpoRecord[]): BandMix {
  const band: BandMix = { above: 0, top: 0, within: 0, bottom: 0, below: 0 };
  for (const r of rs) {
    const { finalPrice: p, priceBandLow: lo, priceBandHigh: hi } = r.offer;
    if (p != null && lo != null && hi != null) band[p > hi ? 'above' : p === hi ? 'top' : p > lo ? 'within' : p === lo ? 'bottom' : 'below']++;
  }
  return band;
}
