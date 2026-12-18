import { describe, it, expect } from 'vitest';
import { buildHoldings, visibleHoldings, valueHolding, type Holding } from '@/lib/holdings';

const rec = { id: 'r1', name: '유캐스트', listing: '2026-11-30', finalPrice: 19_000, dart: 'https://dart/x', brokers: ['유진', '신영'] };
const lot = (firm: string, shares: number, more = {}) => ({ firm, shares, ...more });
const E = { obligation: [], conditional: [], investment: [] };

describe('buildHoldings', () => {
  it('turns parsed holdings into rows per broker with the date each can be sold', () => {
    const rows = buildHoldings({ ...rec, brokers: ['유진'] }, {
      ...E,
      obligation: [lot('유진투자증권㈜', 24_000, { amountKrw: 456_000_000, lockup: { months: 6 } })],
      investment: [lot('유진투자증권', 76_923, { lockup: { months: 6 } })],
      warrant: { shares: 40_000, fromMonths: 3, toMonths: 18, price: 19_000 },
    });
    expect(rows).toEqual([
      { recordId: 'r1', company: '유캐스트', listing: '2026-11-30', broker: '유진', kind: 'obligation', shares: 24_000, amountKrw: 456_000_000,
        pricePerShare: 19_000, sellableFrom: '2027-05-30', source: 'https://dart/x' },
      { recordId: 'r1', company: '유캐스트', listing: '2026-11-30', broker: '유진', kind: 'investment', shares: 76_923, sellableFrom: '2027-05-30', source: 'https://dart/x' },
      { recordId: 'r1', company: '유캐스트', listing: '2026-11-30', broker: '유진', kind: 'warrant', shares: 40_000, pricePerShare: 19_000,
        sellableFrom: '2027-02-28', until: '2028-05-30', source: 'https://dart/x' },
    ]);
  });

  it('co-led offering: one obligation row per broker; investment only for brokers of this offering', () => {
    const rows = buildHoldings({ ...rec, brokers: ['NH', '유진'] }, { ...E,
      obligation: [lot('엔에이치투자증권㈜', 24_780, { lockup: { months: 12 } }), lot('유진투자증권㈜', 10_620, { lockup: { months: 12 } })],
      investment: [lot('하나증권', 110_912), lot('유진투자증권', 5)] });
    expect(rows.map(r => `${r.broker} ${r.kind} ${r.shares}`)).toEqual(['NH obligation 24780', '유진 obligation 10620', '유진 investment 5']);
  });

  it('warrant goes to the lead broker; with co-leads the note says the split is not in the filing', () => {
    const rows = buildHoldings({ ...rec, brokers: ['NH', '유진'] }, { ...E, warrant: { shares: 1, fromMonths: 3, toMonths: 18 } });
    expect(rows[0]).toMatchObject({ broker: 'NH', note: '공동주관 (NH·유진): 회사별 배분은 공시 확인' });
  });

  it('obligation and 1% shares not issued because the firms took unsubscribed shares: only the unsubscribed row stays', () => {
    const rows = buildHoldings(rec,
      { ...E, obligation: [lot('유진투자증권㈜', 24_000, { lockup: { months: 6 } })], conditional: [lot('유진투자증권㈜', 8_000)] },
      { obligationCancelled: true, conditionalCancelled: true, unsubscribed: 111_447, unsubscribedBy: ['유진투자증권', '신영증권'] });
    expect(rows.map(r => r.kind)).toEqual(['unsubscribed']);
    expect(rows[0]).toMatchObject({ broker: '유진·신영', shares: 111_447, sellableFrom: '2026-11-30', note: '유진·신영 공동 인수 (회사별 수량은 공시에 없음) · 실권주가 의무인수분·1% 의무취득분보다 많아 둘 다 발행 안 함' });
  });

  it('says why the 1% and obligation shares are gone, and splits shared unsubscribed shares by underwriting share as an estimate', () => {
    const rows = buildHoldings({ ...rec, syndicate: [{ name: '유진증권', shares: 760_000 }, { name: '신영증권', shares: 40_000 }] },
      { ...E, obligation: [lot('유진투자증권㈜', 24_000)], conditional: [lot('유진투자증권㈜', 8_000)] },
      { obligationCancelled: true, conditionalCancelled: true, unsubscribed: 111_447, unsubscribedBy: ['유진투자증권', '신영증권'] });
    expect(rows[0].note).toBe('유진·신영 공동 인수 · 인수 비율로 나누면 유진 약 105,875주, 신영 약 5,572주 (추정) · 실권주가 의무인수분·1% 의무취득분보다 많아 둘 다 발행 안 함');
  });

  it('1% shares without an issuance report yet are kept but marked unconfirmed', () => {
    const rows = buildHoldings(rec, { ...E, conditional: [lot('유진투자증권', 8_000, { amountKrw: 152_000_000 })] });
    expect(rows[0]).toMatchObject({ broker: '유진', kind: 'conditional', shares: 8_000, sellableFrom: '2027-05-30', unconfirmed: true, note: '취득 여부 미확인 (증권발행실적보고서 전)' });
  });

  it('not listed yet: no sellable date', () => {
    const rows = buildHoldings({ ...rec, listing: undefined }, { ...E, obligation: [lot('유진투자증권', 1_000, { lockup: { months: 6 } })] });
    expect(rows[0].sellableFrom).toBeUndefined();
  });
});

describe('visibleHoldings', () => {
  const row = (sellableFrom?: string, until?: string): Holding =>
    ({ recordId: 'r', company: 'c', broker: '유진', kind: 'obligation', shares: 1, sellableFrom, until, source: '' });
  it('keeps rows not yet sellable, sellable within the last year, warrants still exercisable, and not-yet-listed; sorted by date', () => {
    const rows = [row('2025-12-01'), row('2025-12-20'), row('2027-01-01'), row('2025-01-01', '2026-12-31'), row(undefined)];
    expect(visibleHoldings(rows, '2026-12-15').map(r => r.sellableFrom ?? '-'))
      .toEqual(['2025-01-01', '2025-12-20', '2027-01-01', '-']);
  });
});

describe('valueHolding', () => {
  const base: Holding = { recordId: 'r1', company: '유캐스트', broker: '유진', kind: 'obligation', shares: 1000, pricePerShare: 10_000, source: 'x' };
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

describe('1% 의무취득분: 확약 기관 배정이 의무배정 수량에 못 미칠 때만 취득', () => {
  const R = (filed: string) => ({ ...rec, brokers: ['한투'], filed });
  const F = { ...E, conditional: [lot('한국투자증권㈜', 7_000, { amountKrw: 77_000_000 })] };
  const base = { obligationCancelled: false, conditionalCancelled: false, unsubscribedBy: [] };
  it('committed allocation clears the bar (40% for filings from 2026): not bought, row dropped', () => {
    expect(buildHoldings(R('2026-02-10'), F, { ...base, lockupMin: 0.7251, lockupMax: 0.9416 })).toEqual([]);
  });
  it('committed allocation falls short: bought, row kept', () => {
    expect(buildHoldings(R('2026-02-10'), F, { ...base, lockupMin: 0.1, lockupMax: 0.2 })[0])
      .toMatchObject({ kind: 'conditional', shares: 7_000, note: '확약 배정 미달로 취득 (실적보고서 기준)' });
  });
  it('filings first made by 2025 use 30%', () => {
    expect(buildHoldings(R('2025-11-03'), F, { ...base, lockupMin: 0.33, lockupMax: 0.5 })).toEqual([]);
    expect(buildHoldings(R('2026-01-05'), F, { ...base, lockupMin: 0.33, lockupMax: 0.5 })[0]).toMatchObject({ unconfirmed: true });
  });
  it('no issuance report yet, or the table is missing: kept but marked unconfirmed', () => {
    expect(buildHoldings(R('2026-02-10'), F)[0]).toMatchObject({ unconfirmed: true, note: '취득 여부 미확인 (증권발행실적보고서 전)' });
    expect(buildHoldings(R('2026-02-10'), F, base)[0]).toMatchObject({ unconfirmed: true, note: '취득 여부 미확인 (확약 배정 현황 없음)' });
  });
});

