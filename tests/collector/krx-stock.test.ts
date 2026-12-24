import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseStockRows, updateLongPrices, type LongPrices, type StockRow } from '../../collector/sources/krx';
import { rec } from '../helpers/record';

const fx = (f: string) => JSON.parse(readFileSync(`tests/fixtures/krx/${f}`, 'utf-8'));

describe('parseStockRows', () => {
  it('reads close and listed shares by short code', () => {
    const m = parseStockRows(fx('sto_ksq_bydd_trd.json'));
    expect(m.get('060310')).toEqual({ close: 1242, shares: 53059040 });
    expect(m.size).toBe(3);
  });
  it('a holiday gives an empty table', () => {
    expect(parseStockRows({ OutBlock_1: [] }).size).toBe(0);
  });
});

describe('updateLongPrices', () => {
  const T = '2026-12-16';
  // a: 2023-03-10 상장 → 2년 2025-03-10(월), 3년 2026-03-10(화). b: 2025-06-02 상장 → 2년 아직
  const recs = [
    rec({ id: 'a', market: 'KOSDAQ', dates: { listing: '2023-03-10' } }),
    rec({ id: 'b', market: 'KOSDAQ', dates: { listing: '2025-06-02' } }),
    rec({ id: 'moved', market: 'KOSDAQ', dates: { listing: '2024-01-05' } }),   // 나중에 코스피로 옮김
    rec({ id: 'gone', market: 'KOSPI', dates: { listing: '2023-03-10' } }),      // 상장폐지
  ];
  const codes: Record<string, string> = { a: '111110', b: '222220', moved: '333330', gone: '444440' };
  const tables: Record<string, Record<string, StockRow>> = {
    'KOSDAQ 2026-12-16': { '111110': { close: 900, shares: 300 }, '222220': { close: 5, shares: 1 } },
    'KOSPI 2026-12-16': { '333330': { close: 70, shares: 10 } },
    'KOSDAQ 2025-03-10': { '111110': { close: 2000, shares: 100 } },
    'KOSDAQ 2026-03-10': { '111110': { close: 800, shares: 300 } },
    'KOSDAQ 2026-01-05': {},                       // 휴장 → 하루 앞
    'KOSDAQ 2026-01-02': { '999990': { close: 1, shares: 1 } },
    'KOSPI 2026-01-02': { '333330': { close: 60, shares: 10 } },
  };
  const calls: string[] = [];
  const fetchTable = async (m: 'KOSPI' | 'KOSDAQ', d: string) => {
    calls.push(`${m} ${d}`);
    return new Map(Object.entries(tables[`${m} ${d}`] ?? {}));
  };

  it('stores the close and listed shares 2 and 3 years after listing, steps back over holidays, tries the other market, and records today\'s shares', async () => {
    const out = await updateLongPrices(recs, id => codes[id], { byId: {}, now: {} }, T, fetchTable, 200);
    expect(out.latest).toBe('2026-12-16');
    expect(out.byId.a).toEqual({ year2: { date: '2025-03-10', close: 2000, shares: 100 }, year3: { date: '2026-03-10', close: 800, shares: 300 } });
    expect(out.byId.b).toBeUndefined();
    expect(out.byId.moved?.year2).toEqual({ date: '2026-01-02', close: 60, shares: 10 });
    expect(out.byId.gone?.year2).toEqual({ missing: true });     // 시세가 없어도 다시 받지 않게 표시
    expect(out.now).toEqual({ a: 300, b: 1, moved: 10 });
  });

  it('keeps the listed shares of SPACs, REITs and transfers too, without their long-run prices', async () => {
    const out = await updateLongPrices([rec({ id: 'a', listingType: 'spac', market: 'KOSDAQ', dates: { listing: '2023-03-10' } })], id => codes[id], { byId: {}, now: {} }, T, fetchTable, 200);
    expect(out.now).toEqual({ a: 300 }); expect(out.byId).toEqual({});
  });
  it('does not fetch dates it already has, and stops at the call limit', async () => {
    const prev: LongPrices = { latest: T, now: { a: 300 }, byId: { a: { year2: { date: '2025-03-10', close: 2000, shares: 100 } } } };
    calls.length = 0;
    const out = await updateLongPrices([recs[0]], id => codes[id], prev, T, fetchTable, 1);
    expect(calls).toEqual(['KOSDAQ 2026-03-10']);
    expect(out.byId.a.year3).toEqual({ date: '2026-03-10', close: 800, shares: 300 });
  });

  it('a bad reply (empty body) on the latest day skips to the day before; on a target date it stops and keeps what it already has', async () => {
    const bad = async (m: 'KOSPI' | 'KOSDAQ', d: string) => {
      if (d === '2026-12-16' || d === '2026-03-10') throw new SyntaxError('Unexpected end of JSON input');
      if (d === '2026-12-15') return new Map(Object.entries({ '111110': { close: 1, shares: 300 } }));
      return new Map(Object.entries(tables[`${m} ${d}`] ?? {}));
    };
    const out = await updateLongPrices([recs[0]], id => codes[id], { byId: {}, now: {} }, T, bad, 200);
    expect(out.latest).toBe('2026-12-15');
    expect(out.byId.a.year2).toEqual({ date: '2025-03-10', close: 2000, shares: 100 });
    expect(out.byId.a.year3).toBeUndefined();                    // 다음 수집에서 다시 받음
  });
});

