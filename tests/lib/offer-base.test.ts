import { describe, it, expect } from 'vitest';
import { offerBase, returnOf } from '@/lib/format';
import { rec } from '../helpers/record';

describe('offerBase / returnOf', () => {
  it('uses the split-adjusted offer price from KIND when there is one', () => {
    const r = rec({ offer: { finalPrice: 12_000 }, prices: { adjOfferPrice: 30_782, firstDayClose: 29_757 } });
    expect(offerBase(r)).toBe(30_782);
    expect(returnOf(r, r.prices.firstDayClose)).toBeCloseTo(29_757 / 30_782 - 1);
  });
  it('falls back to the final offer price', () => {
    const r = rec({ offer: { finalPrice: 10_000 }, prices: { firstDayClose: 15_000 } });
    expect(returnOf(r, r.prices.firstDayClose)).toBeCloseTo(0.5);
  });
  it('no price → undefined', () => expect(returnOf(rec({ offer: { finalPrice: 10_000 } }), undefined)).toBeUndefined());
});
