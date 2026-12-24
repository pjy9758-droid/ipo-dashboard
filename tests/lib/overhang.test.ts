import { describe, it, expect } from 'vitest';
import { floatWithin, overhangRows } from '@/lib/overhang';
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

describe('overhangRows 주식 수 (유통가능물량 자료가 있는 회사)', () => {
  const f = { no: '1', total: 1_000_000, src: 'holders' as const, steps: [{ m: 0, n: 300_000 }, { m: 1, n: 500_000 }, { m: 3, n: 530_000 }, { m: 30, n: 1_000_000 }],
    who: { '1': { '기존 주주': 150_000, '최대주주 등': 50_000 }, '3': { '주관사': 30_000 }, '30': { '최대주주 등': 470_000 } }, inst: { no: '2', lock: { '1m': 40_000, '6m': 5_000 } } };
  const view = (x: object, h: Holding[] = [], days = 90) => overhangRows([a], h, T, days, { a: { ...f, ...x } }).map(r => [r.date, r.label, r.shares, r.share]);
  it('gives shares and share of all listed stock for institutions and each holder group, and drops periods with nothing', () => {
    expect(view({})).toEqual([['2026-12-20', '기관 확약 1개월', 40_000, 0.04], ['2026-12-20', '기존 주주 1개월', 150_000, 0.15], ['2026-12-20', '최대주주 등 1개월', 50_000, 0.05], ['2027-02-20', '주관사 3개월', 30_000, 0.03]]);
  });
  it('does not list the underwriter twice when its own holding row is there', () => {
    const h: Holding[] = [{ recordId: 'a', company: '가', broker: 'NH', kind: 'obligation', shares: 30_000, sellableFrom: '2027-02-20', source: '' }];
    expect(view({}, h).filter(x => x[0] === '2027-02-20').map(x => x[1])).toEqual(['NH 의무인수분']);
  });
  it('takes the underwriter\'s own rows out of a period total', () => {
    const h: Holding[] = [{ recordId: 'a', company: '가', broker: 'KB', kind: 'obligation', shares: 30_000, sellableFrom: '2027-02-20', source: '' }];
    expect(view({ who: undefined, inst: { no: '2', lock: {} } }, h).map(x => x.slice(1, 3))).toEqual([['보호예수 1개월', 200_000], ['KB 의무인수분', 30_000]]);
  });
  it('one row with the period total when shares by holder are unknown', () => {
    expect(view({ who: undefined, inst: { no: '2', lock: {} } }).map(x => x.slice(1, 3))).toEqual([['보호예수 1개월', 200_000], ['보호예수 3개월', 30_000]]);
  });
  it('takes institutions out of the holder row when the filing already counted them', () => {
    const e = { steps: [{ m: 0, n: 300_000 }, { m: 0.5, n: 310_000 }, { m: 1, n: 500_000 }], who: undefined, inst: { no: '2', lock: { '15d': 10_000, '1m': 40_000 } } };
    expect(view(e).map(x => x.slice(1, 3))).toEqual([['기관 확약 1개월', 40_000], ['보호예수 1개월', 150_000]]);
  });
  it('falls back to the overall ratio when the allotment was not read', () => {
    const r = overhangRows([a], [], T, 30, { a: { ...f, inst: undefined } }); expect(r[0]).toMatchObject({ label: '기관 확약 1개월', lockupRatio: 0.3 }); expect(r[0].shares).toBeUndefined();
  });
  it('only sends what the window needs', () => { expect(Object.keys(floatWithin([a, b], { a: f, b: { ...f, steps: [{ m: 0, n: 1 }, { m: 30, n: 1_000_000 }], inst: undefined } }, T, 90))).toEqual(['a']); });
});
