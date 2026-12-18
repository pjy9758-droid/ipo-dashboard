import { describe, it, expect } from 'vitest';
import { yearlyStats, pricingByPeriod, yearAsOf, cumulativeListings, horizonReturns } from '@/lib/yearly';
import { rec } from '../helpers/record';

const T = '2026-12-15';
const L = (id: string, listing: string, p: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, dates: { listing }, ...p, offer: { finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, amountKrw: 100e8, ...p.offer } });

describe('yearlyStats', () => {
  const rs = [
    L('a', '2026-03-01', { market: 'KOSPI', results: { institutionalCompetition: 900, lockupRatio: 0.2 }, prices: { firstDayClose: 20_000, latest: 12_000 } }),
    L('b', '2026-05-01', { results: { institutionalCompetition: 100, lockupRatio: 0.1 }, prices: { firstDayClose: 9_000, latest: 5_000 }, offer: { finalPrice: 8_000 } }),
    L('스팩', '2026-06-01', { listingType: 'spac', offer: { amountKrw: 50e8 } }),
    L('예정', '2026-12-20'),                                   // 아직 상장 전 → 세지 않음
    L('작년', '2025-07-01'),
    rec({ id: 'p1', dates: { preReviewFiled: '2026-02-01', reviewResult: '2026-04-02' }, reviewOutcome: 'approved' }),
    rec({ id: 'p2', dates: { preReviewFiled: '2026-03-01', reviewResult: '2026-05-01' }, reviewOutcome: 'withdrawn' }),
    rec({ id: 'p3', dates: { preReviewFiled: '2026-11-01' } }),
  ];
  const y = yearlyStats(rs, T);
  const y26 = y.find(x => x.year === 2026)!;

  it('covers 2016 through this year, newest first', () => {
    expect(y[0].year).toBe(2026);
    expect(y.at(-1)!.year).toBe(2016);
    expect(y).toHaveLength(11);
  });
  it('counts general listings only (스팩·리츠·이전상장 제외), only already listed', () => {
    expect(y26.listed).toBe(2);
    expect(y26.general).toBe(2);
    expect(y26.kospi).toBe(1);
    expect(y26.kosdaq).toBe(1);
    expect(y26.amount).toBe(200e8);
  });
  it('pricing and after-market figures use general listings only', () => {
    expect(y26.band).toEqual({ above: 0, top: 1, within: 0, bottom: 1, below: 0 });
    expect(y26.medianInst).toBe(500);
    expect(y26.avgLockup).toBeCloseTo(0.15);
    expect(y26.avgFirstDay).toBeCloseTo((1 + 0.125) / 2);     // +100%, +12.5%
    expect(y26.avgCurrent).toBeCloseTo((0.2 - 0.375) / 2);    // +20%, -37.5%
    expect(y26.belowOfferNow).toBe(1);
    expect(y26.withCurrent).toBe(2);
  });
  it('pre-review counts by filing year with outcomes and average days', () => {
    expect(y26.filed).toBe(3);
    expect(y26.approved).toBe(1);
    expect(y26.withdrawn).toBe(1);
    expect(y26.rejected).toBe(0);
    expect(y26.avgReviewDays).toBe(60.5);   // 60일, 61일
  });
});

describe('first-day sanity', () => {
  it('drops first-day returns outside the legal first-day range (-40%~+300%) and counts them', () => {
    const rs = [
      L('ok', '2016-05-01', { prices: { firstDayClose: 12_000 } }),
      L('수정주가', '2016-11-04', { prices: { firstDayClose: 2_865_000 } }),   // 이후 병합으로 수정된 값
      L('분할', '2016-11-28', { prices: { firstDayClose: 1_055 } }),
    ];
    const y16 = yearlyStats(rs, T).find(x => x.year === 2016)!;
    expect(y16.avgFirstDay).toBeCloseTo(0.2);
    expect(y16.firstDayExcluded).toBe(2);
  });
});

describe('adjusted offer price', () => {
  it('returns use KIND (수정) 공모가 so a later merger does not look like +700%', () => {
    const r = L('병합', '2016-11-04', { prices: { adjOfferPrice: 2_400_000, firstDayClose: 2_865_000 } });
    const y16 = yearlyStats([r], T).find(x => x.year === 2016)!;
    expect(y16.avgFirstDay).toBeCloseTo(2_865_000 / 2_400_000 - 1);
    expect(y16.firstDayExcluded).toBe(0);
  });
});

describe('pricingByPeriod', () => {
  const rs = [
    L('a', '2026-01-10', { results: { institutionalCompetition: 900 } }),
    L('b', '2026-02-10', { results: { institutionalCompetition: 100 }, offer: { finalPrice: 8_000 } }),
    L('c', '2026-05-03', { results: { institutionalCompetition: 300 } }),
    L('d', '2025-12-01'),
  ];
  it('quarters of one year, Q1 first, empty quarters kept', () => {
    const q = pricingByPeriod(rs, T, 'quarter', 2026);
    expect(q.map(x => x.label)).toEqual(['1분기', '2분기', '3분기', '4분기']);
    expect(q[0].general).toBe(2);
    expect(q[0].medianInst).toBe(500);
    expect(q[0].band).toMatchObject({ top: 1, bottom: 1 });
    expect(q[2].general).toBe(0);
  });
  it('months of one year stop at the current month', () => {
    const m = pricingByPeriod(rs, T, 'month', 2026);
    expect(m).toHaveLength(12);
    expect(m[4]).toMatchObject({ label: '5월', general: 1 });
    expect(pricingByPeriod(rs, '2026-03-20', 'month', 2026)).toHaveLength(3);
  });
  it('years mode lists every year newest first', () => {
    const y = pricingByPeriod(rs, T, 'year');
    expect(y[0]).toMatchObject({ label: '2026', general: 3 });
    expect(y[1]).toMatchObject({ label: '2025', general: 1 });
  });
});

describe('same point in the year', () => {
  const rs = [
    L('a', '2025-03-01'), L('b', '2025-11-20'),
    rec({ id: 'p1', dates: { preReviewFiled: '2025-02-01', reviewResult: '2025-06-01' }, reviewOutcome: 'approved' }),
    rec({ id: 'p2', dates: { preReviewFiled: '2025-04-01', reviewResult: '2025-12-01' }, reviewOutcome: 'approved' }),
    rec({ id: 'p3', dates: { preReviewFiled: '2025-09-01' } }),
  ];
  it('yearAsOf counts only what happened by that month-day', () => {
    const y = yearAsOf(rs, 2025, '05-31')!;
    expect(y.listed).toBe(1);
    expect(y.filed).toBe(2);        // p1, p2 (p3는 9월)
    expect(y.approved).toBe(0);     // 결과가 6월·12월
    expect(yearAsOf(rs, 2025, '06-30')!.approved).toBe(1);
    expect(yearAsOf(rs, 2025, '12-31')!.listed).toBe(2);
  });
  it('cumulativeListings: running count per month, stopping at the cutoff', () => {
    expect(cumulativeListings(rs, 2025)).toEqual([0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2]);
    expect(cumulativeListings(rs, 2025, '05-31')).toEqual([0, 0, 1, 1, 1, null, null, null, null, null, null, null]);
  });
  it('스팩·리츠·이전상장 are left out of listing counts', () => {
    const more = [...rs, L('스팩', '2025-04-01', { listingType: 'spac' }), L('리츠', '2025-04-02', { listingType: 'reit' }), L('이전', '2025-04-03', { listingType: 'transfer' })];
    expect(yearAsOf(more, 2025, '12-31')!.listed).toBe(2);
    expect(cumulativeListings(more, 2025)[11]).toBe(2);
  });
});

describe('horizonReturns', () => {
  const P = (id: string, listing: string, prices: Record<string, number>) => L(id, listing, { offer: { finalPrice: 10_000 }, prices });
  it('average return vs offer price at 1/3/6 months and 1 year, per listing year, with how many companies each average covers', () => {
    const rs = [P('a', '2025-01-10', { month1: 12_000, month3: 11_000, month6: 9_000, year1: 8_000 }),
      P('b', '2025-03-10', { month1: 10_000, month3: 13_000, month6: 11_000, year1: 12_000 }),
      P('c', '2026-11-01', { month1: 15_000 })];
    const rows = horizonReturns(rs, '2026-12-15');
    const y25 = rows.find(r => r.year === 2025)!;
    expect(y25.cells.map(c => [c.key, c.avg && Math.round(c.avg * 1000) / 1000, c.n, c.below])).toEqual([
      ['month1', 0.1, 2, 0], ['month3', 0.2, 2, 0], ['month6', 0, 2, 1], ['year1', 0, 2, 1], ['year2', null, 0, 0], ['year3', null, 0, 0]]);
    const y26 = rows.find(r => r.year === 2026)!;
    expect(y26.cells.map(c => c.n)).toEqual([1, 0, 0, 0, 0, 0]);   // 3개월이 아직 안 지남
  });
});

describe('스팩합병 상장은 상장 건수에 포함', () => {
  it('counts SPAC-merger listings but keeps pricing on general listings', () => {
    const rs = [L('g', '2026-03-01', { results: { institutionalCompetition: 500 } }), L('m', '2026-04-01', { listingType: 'spac_merger' }), L('s', '2026-05-01', { listingType: 'spac' })];
    const y = yearlyStats(rs, '2026-12-15')[0];
    expect(y.listed).toBe(2);
    expect(y.general).toBe(1);
    expect(y.medianInst).toBe(500);
    expect(cumulativeListings(rs, 2026)[11]).toBe(2);
  });
});

import { longReturn } from '@/lib/yearly';

describe('2·3년 수익률 (KRX 종가, 분할·무상증자 보정)', () => {
  const R = (adj?: number) => L('x', '2022-01-10', { offer: { finalPrice: 10_000 }, prices: adj ? { adjOfferPrice: adj } : {} });
  it('no share event: compares with the final offer price', () => {
    expect(longReturn(R(), { date: '2024-01-10', close: 15_000, shares: 100 }, 100)).toBeCloseTo(0.5);
  });
  it('split before the 2-year date (shares at that date already grew): compares with the adjusted offer price', () => {
    // 1:5 분할 → 수정 공모가 2,000원. 2년 뒤 주식수가 이미 지금과 같음
    expect(longReturn(R(2_000), { date: '2024-01-10', close: 3_000, shares: 500 }, 500)).toBeCloseTo(0.5);
  });
  it('split after the 2-year date (shares grew later): compares with the final offer price', () => {
    expect(longReturn(R(2_000), { date: '2024-01-10', close: 15_000, shares: 100 }, 500)).toBeCloseTo(0.5);
  });
  it('share counts that match neither case (e.g. a reverse split mixed with new shares) give nothing instead of a guess', () => {
    // 병합으로 수정 공모가 38,686원 (확정 3,200원). 그날 주식수가 지금의 3배: 1/12 도 1 도 아님
    const r = L('x', '2021-06-01', { offer: { finalPrice: 3_200 }, prices: { adjOfferPrice: 38_686 } });
    expect(longReturn(r, { date: '2023-06-01', close: 1_599, shares: 300 }, 100)).toBeUndefined();
  });
  it('a share event without share counts, or no price, gives nothing', () => {
    expect(longReturn(R(2_000), { date: '2024-01-10', close: 3_000, shares: 500 }, undefined)).toBeUndefined();
    expect(longReturn(R(), { missing: true }, 100)).toBeUndefined();
    expect(longReturn(R(), undefined, 100)).toBeUndefined();
  });

  it('horizonReturns adds 2년 and 3년 columns from the KRX closes, only for companies past that date', () => {
    const rs = [L('a', '2023-03-10', { offer: { finalPrice: 10_000 } }), L('b', '2024-06-03', { offer: { finalPrice: 10_000 } })];
    const long = { now: { a: 1, b: 1 }, byId: {
      a: { year2: { date: '2025-03-10', close: 12_000, shares: 1 }, year3: { date: '2026-03-10', close: 7_000, shares: 1 } },
      b: { year2: { date: '2026-06-03', close: 9_000, shares: 1 } } } };
    const rows = horizonReturns(rs, '2026-12-15', long);
    const cell = (y: number, k: string) => rows.find(r => r.year === y)!.cells.find(c => c.key === k)!;
    expect([cell(2023, 'year2').avg, cell(2023, 'year2').n]).toEqual([expect.closeTo(0.2), 1]);
    expect([cell(2023, 'year3').avg, cell(2023, 'year3').below]).toEqual([expect.closeTo(-0.3), 1]);
    expect([cell(2024, 'year2').avg, cell(2024, 'year3').n]).toEqual([expect.closeTo(-0.1), 0]);
  });
});
