import { describe, it, expect } from 'vitest';
import { quarterlyPricing, pricingGroups } from '@/lib/pricing';
import { rec } from '../helpers/record';

const L = (id: string, listing: string, p: number, comp?: number, close?: number, extra = {}) => rec({ id, name: id, dates: { listing },
  offer: { priceBandLow: 10000, priceBandHigh: 12000, finalPrice: p }, results: { institutionalCompetition: comp }, prices: { firstDayClose: close }, ...extra });
const rows = [
  L('a', '2026-11-02', 13000, 900, 30000),   // 상단 초과, +130.8%
  L('b', '2026-10-15', 12000, 700, 18000),   // 상단, +50%
  L('c', '2026-12-01', 11000, 100, 10000),   // 밴드 내, 공모가 하회
  L('d', '2026-08-01', 9000, 50, 9900),      // 3Q 하단 미만, +10%
  L('e', '2026-12-30', 12000),               // 아직 상장 전 → 제외
  L('f', '2026-11-20', 12000, 999, 99999, { listingType: 'spac' }), // 스팩 제외
];

describe('quarterlyPricing', () => {
  it('groups listings by quarter, newest first, with band position and first-day return buckets', () => {
    const q = quarterlyPricing(rows, '2026-12-15', 8);
    expect(q.map(x => x.quarter)).toEqual(['2026 4Q', '2026 3Q']);
    expect(q[0]).toMatchObject({ listed: 3, band: { above: 1, top: 1, within: 1, bottom: 0, below: 0 },
      medianComp: 700, firstDay: { down: 1, to50: 0, to100: 1, over100: 1 } });
    expect(q[1].band.below).toBe(1);
    expect(q[1].firstDay.to50).toBe(1);
  });
  it('limits to the last n quarters that have listings', () => {
    expect(quarterlyPricing(rows, '2026-12-15', 1).length).toBe(1);
  });
});

describe('pricingGroups', () => {
  it('by year: every year with listings, newest first', () => {
    const more = [...rows, L('g', '2025-03-01', 12000, 300, 15000)];
    expect(pricingGroups(more, '2026-12-15', 'year').map(x => [x.quarter, x.listed])).toEqual([['2026', 4], ['2025', 1]]);
  });
  it('by quarter: quarters of the chosen year', () => {
    const more = [...rows, L('g', '2025-03-01', 12000, 300, 15000)];
    expect(pricingGroups(more, '2026-12-15', 'quarter', 2026).map(x => x.quarter)).toEqual(['2026 4Q', '2026 3Q']);
    expect(pricingGroups(more, '2026-12-15', 'quarter', 2025).map(x => x.quarter)).toEqual(['2025 1Q']);
  });
  it('by month: months of the chosen year', () => {
    const g = pricingGroups(rows, '2026-12-15', 'month', 2026);
    expect(g.map(x => [x.quarter, x.listed])).toEqual([['2026.12', 1], ['2026.11', 1], ['2026.10', 1], ['2026.08', 1]]);
  });
});
