import { describe, it, expect } from 'vitest';
import { valuation } from '@/lib/valuation';
import { rec } from '../helpers/record';

// 범한메카텍 (38커뮤니케이션 화면 숫자로 검산): 자본금 27,607백만원, 액면가 1,000원, 희망공모가 상단 28,000원
const bumhan = rec({
  offer: { underwriters: [], faceValue: 1000, priceBandLow: 22800, priceBandHigh: 28000 },
  statements: [
    { year: 2025, revenue: 339209, operatingIncome: 6851, netIncome: -18141, equity: 265966, capital: 27607, liabilities: 439190, currentAssets: 300000, currentLiabilities: 210837 },
    { year: 2024, revenue: 490464, operatingIncome: 48261, netIncome: 17392, equity: 284825, capital: 27607 },
  ],
});

describe('valuation', () => {
  const v = valuation(bumhan)!;
  it('per-share figures use 자본금 ÷ 액면가 as the share count', () => {
    expect(v.shares).toBe(27_607_000);
    expect(Math.round(v.years[0].eps!)).toBe(-657);
    expect(Math.round(v.years[0].bps!)).toBe(9634);
    expect(Math.round(v.years[0].sps!)).toBe(12287);
  });
  it('multiples at the offer price (확정 없으면 희망 상단)', () => {
    expect(v.price).toBe(28000);
    expect(v.years[0].per).toBeCloseTo(-42.61, 1);
    expect(v.years[0].pbr).toBeCloseTo(2.91, 2);
    expect(v.years[0].psr).toBeCloseTo(2.28, 2);
  });
  it('ratios', () => {
    expect(v.years[0].roe).toBeCloseTo(-0.0682, 4);
    expect(v.years[0].debtRatio).toBeCloseTo(439190 / 265966, 6);
    expect(v.years[0].currentRatio).toBeCloseTo(300000 / 210837, 6);
    expect(v.years[0].opMargin).toBeCloseTo(6851 / 339209, 6);
    expect(v.years[0].revenueGrowth).toBeCloseTo(339209 / 490464 - 1, 6);
    expect(v.years[1].revenueGrowth).toBeUndefined();   // 그 전 해가 없다
  });
  it('the interim column only sets the share count', () => {
    const r = rec({ offer: { underwriters: [], faceValue: 500, finalPrice: 10000 },
      statements: [{ year: 2026, interim: true, capital: 2595 }, { year: 2025, netIncome: 6512, capital: 1095, equity: 53818 }] });
    const x = valuation(r)!;
    expect(x.shares).toBe(5_190_000);
    expect(x.years.map(y => y.year)).toEqual([2025]);
    expect(x.price).toBe(10000);
  });
  it('no statements → undefined', () => expect(valuation(rec({}))).toBeUndefined());
});
