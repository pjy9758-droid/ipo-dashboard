import type { IpoRecord } from './types';

export interface QuarterPricing {
  quarter: string; listed: number;
  /** 그 분기 상장 회사, 상장일 늦은 순 */
  records: IpoRecord[];
  band: { above: number; top: number; within: number; bottom: number; below: number };
  medianComp: number | null; compCount: number;
  firstDay: { down: number; to50: number; to100: number; over100: number };
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** 분기별 확정공모가 위치와 첫날 수익률 구간. 상장일 기준, 스팩 제외, 최근 n개 분기 */
export function quarterlyPricing(records: IpoRecord[], today: string, n = 8): QuarterPricing[] {
  const by = new Map<string, IpoRecord[]>();
  for (const r of records) {
    const d = r.dates.listing;
    if (!d || d > today || r.listingType === 'spac') continue;
    const q = `${d.slice(0, 4)} ${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}Q`;
    by.set(q, [...(by.get(q) ?? []), r]);
  }
  return [...by.keys()].sort().reverse().slice(0, n).map(quarter => {
    const rs = by.get(quarter)!;
    const band = bandMix(rs);
    const firstDay = { down: 0, to50: 0, to100: 0, over100: 0 };
    for (const r of rs) {
      const { finalPrice: p, priceBandLow: lo, priceBandHigh: hi } = r.offer;
      if (p && r.prices.firstDayClose) {
        const x = r.prices.firstDayClose / p - 1;
        firstDay[x < 0 ? 'down' : x < 0.5 ? 'to50' : x < 1 ? 'to100' : 'over100']++;
      }
    }
    const comps = rs.map(r => r.results.institutionalCompetition).filter((x): x is number => x != null);
    return { quarter, listed: rs.length, records: [...rs].sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!)), band, medianComp: median(comps), compCount: comps.length, firstDay };
  });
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
