import { describe, it, expect } from 'vitest';
import { overhangRows } from '@/lib/overhang';
import type { Holding } from '@/lib/holdings';
import { rec } from '../helpers/record';

const T = '2026-12-18';
const a = rec({ id: 'a', name: '가', market: 'KOSDAQ', dates: { listing: '2026-11-20' }, offer: { finalPrice: 10_000 },
  results: { lockupRatio: 0.3 }, prices: { latest: 15_000, latestDate: '2026-12-17' } });
const b = rec({ id: 'b', name: '나', dates: { listing: '2026-12-10' }, offer: { finalPrice: 20_000 }, results: { lockupRatio: 0 }, prices: { latest: 18_000 } });
const hs: Holding[] = [
  { recordId: 'b', company: '나', broker: '유진', kind: 'obligation', shares: 30_000, pricePerShare: 20_000, sellableFrom: '2027-03-10', source: '' },
  { recordId: 'b', company: '나', broker: '유진', kind: 'warrant', shares: 50_000, pricePerShare: 20_000, sellableFrom: '2027-03-10', until: '2028-06-10', source: '' },
  { recordId: 'b', company: '나', broker: '미래', kind: 'conditional', shares: 9_000, sellableFrom: '2027-01-10', unconfirmed: true, source: '' },
  { recordId: 'a', company: '가', broker: 'NH', kind: 'investment', shares: 100_000, sellableFrom: '2026-12-01', source: '' },
];

describe('overhangRows', () => {
  it('lists institutional lock-up releases and underwriter holdings becoming sellable within the window, soonest first', () => {
    const rows = overhangRows([a, b], hs, T, 90);
    expect(rows.map(r => [r.date, r.name, r.label])).toEqual([
      ['2026-12-20', '가', '기관 확약 1개월'],
      ['2027-02-20', '가', '기관 확약 3개월'],
      ['2027-03-10', '나', '유진 의무인수분'],
      ['2027-03-10', '나', '유진 신주인수권 행사 시작'],
    ]);
  });
  it('carries price context: offer price, latest price and the return, and days left', () => {
    const r = overhangRows([a, b], hs, T, 90)[0];
    expect(r).toMatchObject({ id: 'a', market: 'KOSDAQ', offerPrice: 10_000, latest: 15_000, ret: 0.5, dday: 2, lockupRatio: 0.3 });
    const w = overhangRows([a, b], hs, T, 90).find(x => x.label.includes('신주인수권'))!;
    expect(w).toMatchObject({ shares: 50_000, amountKrw: 1_000_000_000 });
  });
  it('leaves out institutional releases when no institution committed, unconfirmed holdings and past dates', () => {
    const rows = overhangRows([a, b], hs, T, 30);
    expect(rows.map(r => r.label)).toEqual(['기관 확약 1개월']);
  });
});
