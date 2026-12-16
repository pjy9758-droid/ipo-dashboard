import { describe, it, expect } from 'vitest';
import { yearlyStats, trackStats, pricingByPeriod, yearAsOf, cumulativeListings } from '@/lib/yearly';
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
  it('counts listings by market and type, only already listed', () => {
    expect(y26.listed).toBe(3);
    expect(y26.general).toBe(2);
    expect(y26.kospi).toBe(1);
    expect(y26.kosdaq).toBe(2);
    expect(y26.amount).toBe(250e8);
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

describe('track mix per year', () => {
  it('counts general listings by track, unknown separately', () => {
    const rs = [L('t', '2026-01-01', { track: 'tech' }), L('g', '2026-02-01', { track: 'general' }), L('u', '2026-03-01'), L('s', '2026-03-01', { listingType: 'spac' })];
    expect(yearlyStats(rs, T)[0].trackMix).toEqual({ general: 1, tech: 1, growth: 0, unprofitable: 0, bizmodel: 0, unknown: 1 });
  });
});

describe('trackStats', () => {
  it('groups general listings by track with returns, skipping unknown tracks', () => {
    const rs = [
      L('t1', '2025-01-01', { track: 'tech', prices: { firstDayClose: 13_000 } }),
      L('t2', '2026-01-01', { track: 'tech', prices: { firstDayClose: 7_000 } }),
      L('g1', '2026-01-01', { track: 'general', prices: { firstDayClose: 11_000 } }),
      L('n', '2026-01-01'),
    ];
    const t = trackStats(rs, T);
    expect(t.map(x => x.track)).toEqual(['general', 'tech']);
    const tech = t.find(x => x.track === 'tech')!;
    expect(tech.n).toBe(2);
    expect(tech.avgFirstDay).toBeCloseTo(0);
    expect(tech.belowOfferFirstDay).toBe(1);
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
});
