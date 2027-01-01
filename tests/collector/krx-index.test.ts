import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseIndexClose, updateIndex, type IndexData } from '../../collector/sources/krx';
import { rec } from '../helpers/record';

const fx = (f: string) => JSON.parse(readFileSync(`tests/fixtures/krx/${f}`, 'utf-8'));

describe('parseIndexClose', () => {
  it('reads the plain 코스피 / 코스닥 row, not the 외국주포함 row', () => {
    expect(parseIndexClose(fx('idx_kospi_dd_trd.json'), 'KOSPI')).toBe(5039.69);
    expect(parseIndexClose(fx('idx_kosdaq_dd_trd.json'), 'KOSDAQ')).toBe(732.52);
  });
  it('a holiday (no rows) gives undefined', () => {
    expect(parseIndexClose({ OutBlock_1: [] }, 'KOSPI')).toBeUndefined();
  });
});

describe('updateIndex', () => {
  const recs = [
    rec({ id: 'a', market: 'KOSDAQ', dates: { listing: '2025-03-10' } }),
    rec({ id: 'b', market: 'KOSPI', dates: { listing: '2024-06-03' } }),
    rec({ id: 's', market: 'KOSDAQ', listingType: 'spac', dates: { listing: '2025-04-01' } }),     // 스팩은 받지 않음
    rec({ id: 'k', market: 'KONEX', dates: { listing: '2025-05-01' } }),                           // 코넥스는 지수 없음
  ];
  const closes: Record<string, number> = { 'KOSDAQ 2025-03-10': 700, 'KOSPI 2024-06-03': 2600, 'KOSDAQ 2026-12-16': 732.52, 'KOSPI 2026-12-16': 5039.69 };
  const calls: string[] = [];
  const fetchClose = async (m: 'KOSPI' | 'KOSDAQ', d: string) => { calls.push(`${m} ${d}`); return closes[`${m} ${d}`]; };
  it('fills listing dates and the latest trading day, stepping back over days without data', async () => {
    const out = await updateIndex(recs, { KOSPI: {}, KOSDAQ: {} }, '2026-12-17', fetchClose, 100);
    expect(out).toEqual({ latest: '2026-12-16', KOSPI: { '2024-06-03': 2600, '2026-12-16': 5039.69 }, KOSDAQ: { '2025-03-10': 700, '2026-12-16': 732.52 } });
    expect(calls).toContain('KOSPI 2026-12-17');           // 오늘 자료가 아직 없어서 하루 전으로
  });
  it('거래가 멈춘 회사는 마지막으로 거래된 날의 지수도 받는다', async () => {
    const r = rec({ id: 'g', market: 'KOSDAQ', dates: { listing: '2025-03-10' }, prices: { latest: 10, latestDate: '2025-12-15' } } as never);
    const out = await updateIndex([r], { KOSPI: {}, KOSDAQ: {} }, '2026-12-16', async (m, d) => closes[`${m} ${d}`] ?? (d === '2025-12-15' ? 900 : undefined), 100); expect(out.KOSDAQ['2025-12-15']).toBe(900);
  });
  it('does not fetch dates already saved, and stops at the call limit', async () => {
    calls.length = 0;
    const cache: IndexData = { latest: '2026-12-16', KOSPI: { '2024-06-03': 2600, '2026-12-16': 5039.69 }, KOSDAQ: { '2026-12-16': 732.52 } };
    const out = await updateIndex(recs, cache, '2026-12-16', fetchClose, 1);
    expect(calls).toEqual(['KOSDAQ 2025-03-10']);
    expect(out.KOSDAQ['2025-03-10']).toBe(700);
  });
});
