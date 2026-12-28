import { describe, it, expect } from 'vitest';
import { performanceBy, FACTORS } from '@/lib/performance';
import { rec } from '../helpers/record';

const T = '2026-12-15';
const L = (id: string, p: Parameters<typeof rec>[0] = {}) => rec({ id, name: id, ...p,
  dates: { listing: '2025-03-10', ...p.dates }, offer: { underwriters: ['한국투자증권'], finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, amountKrw: 200e8, ...p.offer } });

describe('performanceBy', () => {
  it('has the factors the team asked about', () => {
    expect(FACTORS.map(f => f.label)).toEqual(['기관경쟁률', '밴드 위치', '확약 비율', '공모 규모', '할인율', '대표주관', '섹터', '테마']);
  });

  it('기관경쟁률 1,000:1 이상 vs 미만: average and median returns per horizon, and how many beat the offer price', () => {
    const rs = [
      L('a', { results: { institutionalCompetition: 1200 }, prices: { firstDayClose: 20_000, month6: 15_000 } }),
      L('b', { results: { institutionalCompetition: 1500 }, prices: { firstDayClose: 30_000, month6: 9_000 } }),
      L('c', { results: { institutionalCompetition: 80 }, prices: { firstDayClose: 9_000, month6: 7_000 } }),
      L('d', { results: {} }),                                     // 경쟁률 없음 → 빠짐
    ];
    const g = performanceBy(rs, 'inst', { from: 2016, to: 2026, today: T });
    expect(g.map(x => [x.label, x.n])).toEqual([['100:1 미만', 1], ['100~500:1', 0], ['500~1,000:1', 0], ['1,000:1 이상', 2]]);
    const top = g[3].metrics;
    expect(top.firstDay.avg).toBeCloseTo(1.5);
    expect(top.month6.avg).toBeCloseTo(0.2);
    expect(top.month6.median).toBeCloseTo(0.2);
    expect([top.month6.n, top.month6.up]).toEqual([2, 1]);
  });

  it('밴드 위치 groups by where the final price landed', () => {
    const rs = [L('a', { offer: { finalPrice: 11_000 } }), L('b'), L('c', { offer: { finalPrice: 9_000 } }), L('d', { offer: { finalPrice: 7_000 } })];
    expect(performanceBy(rs, 'band', { from: 2016, to: 2026, today: T }).map(x => [x.label, x.n]))
      .toEqual([['상단 초과', 1], ['상단', 1], ['밴드 내', 1], ['하단', 0], ['하단 미만', 1]]);
  });

  it('공모 규모 uses 300억 / 1,000억 cut-offs; first-day returns outside 60~400% of the price are left out', () => {
    const rs = [L('s', { offer: { amountKrw: 300e8 }, prices: { firstDayClose: 50_000 } }), L('m', { offer: { amountKrw: 500e8 } }), L('b', { offer: { amountKrw: 1_000e8 } })];
    const g = performanceBy(rs, 'size', { from: 2016, to: 2026, today: T });
    expect(g.map(x => [x.label, x.n])).toEqual([['300억 이하', 1], ['300억~1,000억', 1], ['1,000억 이상', 1]]);
    expect(g[0].metrics.firstDay.n).toBe(0);
  });

  it('대표주관 counts a co-led deal for each lead, shows the average applied discount, and keeps the years asked', () => {
    const rs = [
      L('a', { offer: { underwriters: ['NH투자증권', '삼성증권'], valuation: { model: 'PER', perShare: 12_500 } } }),
      L('b', { offer: { underwriters: ['NH투자증권'], valuation: { model: 'PER', perShare: 20_000 } } }),
      L('old', { dates: { listing: '2019-05-01' }, offer: { underwriters: ['NH투자증권'] } }),
    ];
    const g = performanceBy(rs, 'broker', { from: 2024, to: 2026, today: T });
    const nh = g.find(x => x.label === 'NH')!;
    expect(nh.n).toBe(2);
    expect(nh.avgDiscount).toBeCloseTo(0.35);                    // (20% + 50%) / 2
    expect(g.find(x => x.label === '삼성')!.n).toBe(1);
  });
});

describe('performanceBy 2·3년', () => {
  it('adds 2-year and 3-year returns from KRX closes, counting only deals old enough', () => {
    const rs = [
      L('old', { dates: { listing: '2022-03-10' }, results: { institutionalCompetition: 1200 } }),
      L('new', { dates: { listing: '2025-03-10' }, results: { institutionalCompetition: 1300 } }),
    ];
    const long = { now: {}, byId: { old: { year2: { date: '2024-03-11', close: 15_000, shares: 1 }, year3: { date: '2025-03-10', close: 8_000, shares: 1 } } } };
    const top = performanceBy(rs, 'inst', { from: 2016, to: 2026, today: T, long })[3].metrics;
    expect(top.year2.avg).toBeCloseTo(0.5);
    expect(top.year3.avg).toBeCloseTo(-0.2);
    expect([top.year2.n, top.year2.up]).toEqual([1, 1]);
  });
  it('lists the horizons in order with 2년 and 3년 after 1년', async () => {
    const { METRICS } = await import('@/lib/performance');
    expect(METRICS.map(m => m.label)).toEqual(['첫날', '1개월', '3개월', '6개월', '1년', '2년', '3년', '현재']);
  });
});

describe('섹터별, 테마별 성과', () => {
  const rs = [L('a', {}), L('b', {}), L('c', {})], o = { from: 2016, to: 2026, today: T };
  it('테마는 딜이 많은 순서로 모두, 테마를 모르는 회사는 세지 않는다', () => {
    expect(performanceBy(rs, 'theme', { ...o, themes: { a: ['로봇'], b: ['로봇'], c: [] } }).map(g => [g.label, g.n])).toEqual([['로봇', 2]]);
  });
  it('섹터는 업종 코드로 묶고, 코드가 없으면 미분류로 맨 아래', () => {
    const g = performanceBy(rs, 'sector', { ...o, industry: { a: '21102' } }); expect(g.map(x => [x.label, x.n])).toEqual([['바이오·헬스케어', 1], ['미분류', 2]]);
  });
});
