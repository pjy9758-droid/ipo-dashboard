import { describe, it, expect } from 'vitest';
import { offerMarketCap } from '@/lib/market-cap';
import { rec } from '../helpers/record';

const r = (offer: object, profile?: object) => rec({ id: 'a', offer: { underwriters: [], ...offer }, profile } as never);
describe('공모가 기준 시가총액', () => {
  it('takes the cut in the offering off the planned listed shares (제논: 220만주 → 176만주)', () => {
    expect(offerMarketCap(r({ finalPrice: 8000, amountKrw: 14_080_000_000 }, { listingShares: 14_332_500, offerShares: 2_200_000 }))).toBe(8000 * 13_892_500);
  });
  it('uses the planned shares when the offering did not change or its size is unknown', () => {
    expect(offerMarketCap(r({ finalPrice: 1000, amountKrw: 1_000_000_000 }, { listingShares: 5_000_000, offerShares: 1_000_000 }))).toBe(5_000_000_000);
    expect(offerMarketCap(r({ finalPrice: 1000 }, { listingShares: 5_000_000 }))).toBe(5_000_000_000);
  });
  it('is unknown without a final price or listed shares', () => {
    expect(offerMarketCap(r({}, { listingShares: 5_000_000 }))).toBeUndefined();
    expect(offerMarketCap(r({ finalPrice: 1000 }))).toBeUndefined();
  });
});
