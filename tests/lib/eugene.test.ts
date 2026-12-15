import { describe, it, expect } from 'vitest';
import { buildEugeneHoldings, visibleHoldings, valueHolding, type EugeneHolding } from '@/lib/eugene';

const rec = { id: 'r1', name: '유캐스트', listing: '2026-11-30', finalPrice: 19_000, dart: 'https://dart/x' };

describe('buildEugeneHoldings', () => {
  it('turns parsed holdings into rows with the date each can be sold', () => {
    const rows = buildEugeneHoldings(rec, {
      obligation: { shares: 24_000, amountKrw: 456_000_000, lockup: { months: 6 } },
      investment: { shares: 76_923, lockup: { months: 6 } },
      warrant: { shares: 40_000, fromMonths: 3, toMonths: 18, price: 19_000 },
    });
    expect(rows).toEqual([
      { recordId: 'r1', company: '유캐스트', listing: '2026-11-30', kind: 'obligation', shares: 24_000, amountKrw: 456_000_000,
        pricePerShare: 19_000, sellableFrom: '2027-05-30', source: 'https://dart/x' },
      { recordId: 'r1', company: '유캐스트', listing: '2026-11-30', kind: 'investment', shares: 76_923, sellableFrom: '2027-05-30', source: 'https://dart/x' },
      { recordId: 'r1', company: '유캐스트', listing: '2026-11-30', kind: 'warrant', shares: 40_000, pricePerShare: 19_000,
        sellableFrom: '2027-02-28', until: '2028-05-30', source: 'https://dart/x' },
    ]);
  });

  it('obligation and 1% shares not issued because the firm took unsubscribed shares: only the unsubscribed row stays', () => {
    const rows = buildEugeneHoldings(rec,
      { obligation: { shares: 24_000, lockup: { months: 6 } }, conditional: { shares: 8_000 } },
      { obligationCancelled: true, conditionalCancelled: true, unsubscribed: 111_447, unsubscribedBy: ['유진투자증권', '신영증권'] });
    expect(rows.map(r => r.kind)).toEqual(['unsubscribed']);
    expect(rows[0]).toMatchObject({ shares: 111_447, sellableFrom: '2026-11-30', note: '유진투자증권·신영증권 공동 인수 (회사별 수량은 공시에 없음)' });
  });

  it('1% shares are conditional and say so', () => {
    const rows = buildEugeneHoldings(rec, { conditional: { shares: 8_000, amountKrw: 152_000_000 } });
    expect(rows[0]).toMatchObject({ kind: 'conditional', shares: 8_000, sellableFrom: '2027-05-30', note: '의무배정 미달 시에만 취득' });
  });

  it('not listed yet: no sellable date', () => {
    const rows = buildEugeneHoldings({ ...rec, listing: undefined }, { obligation: { shares: 1_000, lockup: { months: 6 } } });
    expect(rows[0].sellableFrom).toBeUndefined();
  });
});

describe('visibleHoldings', () => {
  const row = (sellableFrom?: string, until?: string): EugeneHolding =>
    ({ recordId: 'r', company: 'c', kind: 'obligation', shares: 1, sellableFrom, until, source: '' });
  it('keeps rows not yet sellable, sellable within the last year, warrants still exercisable, and not-yet-listed; sorted by date', () => {
    const rows = [row('2025-12-01'), row('2025-12-20'), row('2027-01-01'), row('2025-01-01', '2026-12-31'), row(undefined)];
    expect(visibleHoldings(rows, '2026-12-15').map(r => r.sellableFrom ?? '-'))
      .toEqual(['2025-01-01', '2025-12-20', '2027-01-01', '-']);
  });
});

describe('valueHolding', () => {
  const base: EugeneHolding = { recordId: 'r1', company: '유캐스트', kind: 'obligation', shares: 1000, pricePerShare: 10_000, source: 'x' };
  it('cost per share, current price, return and gain', () =>
    expect(valueHolding(base, { latest: 15_000, latestDate: '2026-12-12' })).toEqual({ cost: 10_000, price: 15_000, priceDate: '2026-12-12', ret: 0.5, gain: 5_000_000 }));
  it('derives cost from the amount when no per-share price', () =>
    expect(valueHolding({ ...base, pricePerShare: undefined, amountKrw: 125_100_000, shares: 20_850 }, { latest: 5_000 }).cost).toBe(6_000));
  it('실권주 without a price is bought at the offer price', () =>
    expect(valueHolding({ ...base, kind: 'unsubscribed', pricePerShare: undefined }, { latest: 9_300, offerPrice: 18_000 }).cost).toBe(18_000));
  it('신주인수권 below the exercise price shows no loss (행사 여부 미정)', () =>
    expect(valueHolding({ ...base, kind: 'warrant', pricePerShare: 19_000 }, { latest: 9_300, latestDate: '2026-12-12' }))
      .toEqual({ cost: 19_000, price: 9_300, priceDate: '2026-12-12', belowStrike: true }));
  it('신주인수권 above the exercise price shows the gain', () => {
    const v = valueHolding({ ...base, kind: 'warrant', pricePerShare: 10_000 }, { latest: 12_000 });
    expect(v.ret).toBeCloseTo(0.2); expect(v.gain).toBe(2_000_000); expect(v.belowStrike).toBeUndefined();
  });
  it('no price yet → cost only', () =>
    expect(valueHolding(base, undefined)).toEqual({ cost: 10_000 }));
  it('no cost known → price only, no return', () =>
    expect(valueHolding({ ...base, pricePerShare: undefined }, { latest: 7_000 })).toEqual({ price: 7_000 }));
});
