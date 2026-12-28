import { describe, it, expect } from 'vitest';
import { usualAccounts, estimateAllotment } from '@/lib/allot-calc';

describe('estimateAllotment (청약 배정 계산기)', () => {
  // 공모가 10,000원, 일반 배정 100만 주, 경쟁률 1,000:1, 청약 건수 50만 건, 증거금 100만 원(증거금률 50%)
  const base = { price: 10_000, retailShares: 1_000_000, competition: 1000, accounts: 500_000, deposit: 1_000_000 };
  it('turns the deposit into shares applied and splits equal and pro-rata parts', () => {
    const e = estimateAllotment(base);
    expect(e.applied).toBe(200);                 // 100만 원 / (1만 원 × 50%)
    expect(e.equal).toBeCloseTo(1);              // 균등 50만 주 / 50만 건
    expect(e.proRata).toBeCloseTo(0.1);          // 200주 × 50% / 1,000
    expect(e.total).toBeCloseTo(1.1);
  });
  it('without the number of applicants it gives only the pro-rata part', () => {
    const e = estimateAllotment({ ...base, accounts: undefined });
    expect(e.equal).toBeNull();
    expect(e.proRata).toBeCloseTo(0.1);
  });
  it('below the minimum of 10 shares there is nothing', () => {
    const e = estimateAllotment({ ...base, deposit: 40_000 });   // 8주
    expect(e.applied).toBe(8);
    expect(e.total).toBe(0);
    expect(e.belowMin).toBe(true);
  });
  it('matches a real result: 리센스메디컬 KB증권 (배정 175,000주, 청약 401,581,030주, 251,427건)', () => {
    const e = estimateAllotment({ price: 11000, retailShares: 175_000, competition: 401_581_030 / 175_000, accounts: 251_427, deposit: 2_200 * 11000 * 0.5 });
    expect(e.applied).toBe(2200);
    expect(e.equal).toBeCloseTo(0.348, 3);     // 공시: 10주 청약 156,345건 중 53,269건(34%)이 추첨으로 1주
    expect(e.proRata).toBeCloseTo(0.479, 3);   // 공시: 2,200주 청약은 132건 중 127건만 비례 1주 (반올림 경계)
  });
  it('uses the 100% deposit rate, and applies in units of 10 shares', () => {
    expect(estimateAllotment({ ...base, depositRate: 1 }).applied).toBe(100);
    expect(estimateAllotment({ ...base, deposit: 1_049_000 }).applied).toBe(200);
  });
  it('never gives more than applied: undersubscribed means every share applied for', () => {
    expect(estimateAllotment({ ...base, competition: 0.5 })).toMatchObject({ applied: 200, total: 200, full: true });
    expect(estimateAllotment({ ...base, competition: 2, accounts: 1000 }).total).toBe(200);
  });
  it('without a competition rate there is no pro-rata number', () => {
    expect(estimateAllotment({ ...base, competition: 0 })).toMatchObject({ proRata: null, equal: 1, total: 1 });
  });
  it('without the retail shares there is no equal part', () => { expect(estimateAllotment({ ...base, retailShares: 0 }).equal).toBeNull(); });
});

import { oddAccounts } from '@/lib/allot-calc';
describe('경쟁률과 청약 건수가 서로 맞는지', () => {
  const x = { price: 6000, retailShares: 1_000_000, competition: 1000, deposit: 1_000_000 };
  it('too few applications for the competition: gives the average deposit each would have paid', () => { expect(oddAccounts({ ...x, accounts: 10_000 })).toEqual({ few: 300_000_000 }); });
  it('too many: each would have applied for fewer than the 10-share minimum', () => { expect(oddAccounts({ ...x, competition: 2, accounts: 250_000 })).toEqual({ many: 8 }); });
  it('a real result passes (리센스메디컬 KB증권), and so does a missing value', () => {
    expect(oddAccounts({ price: 11000, retailShares: 175_000, competition: 401_581_030 / 175_000, accounts: 251_427, deposit: 1e6 })).toBeNull();
    expect(oddAccounts(x)).toBeNull(); expect(oddAccounts({ ...x, competition: 0, accounts: 5 })).toBeNull();
  });
});

describe('청약 건수를 모를 때', () => {
  it('경쟁률이 비슷했던 공모의 실제 건수 중간값을 쓴다. 경쟁률이 높을수록 많다', () => {
    expect([10, 100, 1000, 2000, 3000].map(usualAccounts)).toEqual([20_000, 60_000, 230_000, 330_000, 410_000]);
  });
  it('제이앤티지 1천만원, 1,000:1: 비례 0.38주만이 아니라 균등 약 2.1주를 더한다', () => {
    const e = estimateAllotment({ price: 26000, retailShares: 965_000, competition: 1000, accounts: usualAccounts(1000), deposit: 10_000_000 });
    expect(e.proRata).toBeCloseTo(0.38); expect(e.equal).toBeCloseTo(2.098, 2); expect(e.total).toBeCloseTo(2.478, 2);
  });
});
