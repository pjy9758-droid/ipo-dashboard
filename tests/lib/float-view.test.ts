import { describe, it, expect } from 'vitest';
import { floatRows, type FloatEntry } from '@/lib/float';

const base: FloatEntry = { no: '1', total: 1000, src: 'holders', steps: [{ m: 0, n: 300 }, { m: 1, n: 500 }, { m: 3, n: 500 }, { m: 6, n: 600 }, { m: 30, n: 1000 }], who: { '1': { '기존 주주': 200 }, '6': { '주관사': 100 }, '30': { '최대주주 등': 400 } } };
describe('floatRows', () => {
  it('gives date, newly released shares and running share, skipping steps that release nothing', () => {
    const r = floatRows(base, '2026-01-30', '2026-03-01');
    expect(r.map(x => [x.label, x.date, x.added, x.cum, Math.round(x.pct * 1000) / 10])).toEqual([
      ['상장일', '2026-01-30', 300, 300, 30], ['1개월', '2026-02-28', 200, 500, 50], ['6개월', '2026-07-30', 100, 600, 60], ['2년 6개월', '2028-07-30', 400, 1000, 100]]);
    expect(r.map(x => x.past)).toEqual([true, true, false, false]); expect(r[2].dday).toBe(151);
    expect(r[3].who).toEqual(['최대주주 등']);
  });
  it('takes locked institutional shares out of listing day and puts them back when they are released', () => {
    const r = floatRows({ ...base, inst: { lock: { '15d': 20, '1m': 30, '3m': 50 } } }, '2026-01-30', '2026-01-30');
    expect(r.map(x => [x.label, x.added, x.cum])).toEqual([['상장일', 200, 200], ['15일', 20, 220], ['1개월', 230, 450], ['3개월', 50, 500], ['6개월', 100, 600], ['2년 6개월', 400, 1000]]);
    expect(r[1].who).toEqual(['기관 확약']); expect(r[1].date).toBe('2026-02-14'); expect(r[2].who).toEqual(['기존 주주', '기관 확약']);
  });
  it('does not take them out twice when the filing already counted a 15-day release', () => {
    const e: FloatEntry = { ...base, steps: [{ m: 0, n: 200 }, { m: 0.5, n: 220 }, { m: 1, n: 1000 }], inst: { lock: { '15d': 20 } } };
    expect(floatRows(e, undefined, '2026-01-30').map(x => [x.cum, x.date])).toEqual([[200, undefined], [220, undefined], [1000, undefined]]);
  });
  it('takes them out when the 15-day release in the filing is someone else\'s', () => {
    const e: FloatEntry = { ...base, steps: [{ m: 0, n: 300 }, { m: 0.5, n: 400 }, { m: 1, n: 1000 }], inst: { lock: { '15d': 20 } } };
    expect(floatRows(e, undefined, '2026-01-30').map(x => x.cum)).toEqual([280, 400, 1000]);
  });
  it('leaves the numbers alone when the allotment could not be read', () => { expect(floatRows({ ...base, inst: { no: '9' } }, undefined, '2026-01-30')[0].cum).toBe(300); });
  it('ignores institutional numbers larger than what trades on day one', () => { expect(floatRows({ ...base, inst: { lock: { '6m': 400 } } }, undefined, '2026-01-30')[0].cum).toBe(300); });
});
import { manShares } from '@/lib/float';
describe('manShares', () => { it('rounds to 만주, and to 억주 for the very large', () => { expect([3_624_356, 934_105, 8_400, 127_680_662].map(manShares)).toEqual(['362만주', '93만주', '8,400주', '1.28억주']); }); });

import { dayOneFloat, floatNow } from '@/lib/float';
describe('현재 유통 비율', () => {
  const e = { no: '1', total: 1000, steps: [{ m: 0, n: 300 }, { m: 1, n: 575 }, { m: 6, n: 1000 }], src: 'period' as const, inst: {} };
  it('follows the release dates, so it depends on the day the page is read', () => {
    const f = dayOneFloat(e, '2026-11-11');
    expect(f.steps).toEqual([['2026-12-11', 0.575], ['2027-05-11', 1]]);
    expect(floatNow(f, '2026-12-10')).toBe(0.3); expect(floatNow(f, '2026-12-11')).toBe(0.575); expect(floatNow(f, '2027-06-01')).toBe(1);
  });
  it('has no dates before the listing day is known', () => { expect(dayOneFloat(e).steps).toBeUndefined(); });
});
