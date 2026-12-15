import { describe, it, expect } from 'vitest';
import { listedRows, COLUMNS, sortRows, averages } from '@/lib/listings';
import { rec } from '../helpers/record';

const L = (id: string, listing: string, extra: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000, priceBandLow: 9000, priceBandHigh: 10000, underwriters: ['유진투자증권(주)'] }, ...extra });
const recs = [
  L('가', '2026-03-02', { prices: { firstDayClose: 20000, latest: 15000 }, results: { institutionalCompetition: 900 } }),
  L('나', '2026-07-10', { market: 'KOSPI', prices: { firstDayClose: 9000 }, offer: { finalPrice: 10000, underwriters: ['미래에셋증권'] } }),
  L('다', '2025-05-01'),
  L('스팩', '2026-04-01', { listingType: 'spac' }),
  L('예정', '2026-12-30'),
];
const T = '2026-12-15';

describe('listedRows', () => {
  it('listings of the year up to today, filtered by market, type, broker and search', () => {
    expect(listedRows(recs, { year: 2026, markets: [], types: [], broker: '', q: '' }, T).map(r => r.id)).toEqual(['나', '스팩', '가']);
    expect(listedRows(recs, { year: 2026, markets: ['KOSPI'], types: [], broker: '', q: '' }, T).map(r => r.id)).toEqual(['나']);
    expect(listedRows(recs, { year: 2026, markets: [], types: ['general'], broker: '유진', q: '' }, T).map(r => r.id)).toEqual(['가']);
    expect(listedRows(recs, { year: null, markets: [], types: [], broker: '', q: '다' }, T).map(r => r.id)).toEqual(['다']);
  });
});

describe('columns', () => {
  const col = (k: string) => COLUMNS.find(c => c.key === k)!;
  it('first-day and current return vs offer price', () => {
    expect(col('firstDay').value(recs[0])).toBeCloseTo(1);
    expect(col('current').value(recs[0])).toBeCloseTo(0.5);
    expect(col('firstDay').format(recs[1])).toBe('-10.0%');
    expect(col('band').format(recs[0])).toBe('상단');
  });
  it('sort by a column, blanks last either way', () => {
    const rows = [recs[0], recs[2], recs[1]];
    expect(sortRows(rows, 'firstDay', 'desc').map(r => r.id)).toEqual(['가', '나', '다']);
    expect(sortRows(rows, 'firstDay', 'asc').map(r => r.id)).toEqual(['나', '가', '다']);
  });
  it('averages of numeric columns over rows that have a value', () => {
    const a = averages([recs[0], recs[1]], ['firstDay', 'institutional']);
    expect(a.firstDay).toBeCloseTo(0.45);
    expect(a.institutional).toBe(900);
  });
});
