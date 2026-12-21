import { describe, it, expect } from 'vitest';
import { estimateAllotment } from '@/lib/allot-calc';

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
});
