import { describe, it, expect } from 'vitest';
import { indexReturn, benchmarkByYear, type IndexData } from '@/lib/benchmark';
import { rec } from '../helpers/record';

const idx: IndexData = { latest: '2026-12-16', KOSPI: { '2025-03-10': 2500, '2026-12-16': 5000 }, KOSDAQ: { '2025-05-02': 800, '2026-03-02': 1000, '2026-12-16': 720 } };
const R = (id: string, market: 'KOSPI' | 'KOSDAQ', listing: string, latest: number, extra = {}) =>
  rec({ id, market, dates: { listing }, offer: { finalPrice: 10_000 }, prices: { latest }, ...extra });

describe('indexReturn', () => {
  it('same market index from listing day to the latest trading day', () => {
    expect(indexReturn(R('a', 'KOSPI', '2025-03-10', 12_000), idx)).toBeCloseTo(1.0);
    expect(indexReturn(R('b', 'KOSDAQ', '2025-05-02', 9_000), idx)).toBeCloseTo(-0.1);
    expect(indexReturn(R('c', 'KOSDAQ', '2025-06-01', 9_000), idx)).toBeUndefined();   // 그날 지수 없음
  });
  it('상장폐지되거나 거래가 멈춘 회사는 마지막으로 거래된 날의 지수와 견준다. 그날 지수가 아직 없으면 비운다', () => {
    const gone = (latestDate: string) => R('g', 'KOSDAQ', '2025-05-02', 9_000, { prices: { latest: 9_000, latestDate } });
    expect(indexReturn(gone('2026-03-02'), idx)).toBeCloseTo(0.25); expect(indexReturn(gone('2026-04-01'), idx)).toBeUndefined(); expect(indexReturn(gone('2026-12-15'), idx)).toBeCloseTo(-0.1);
  });
});

describe('benchmarkByYear', () => {
  it('averages stock and index returns over the same companies, and the gap', () => {
    const rs = [R('a', 'KOSPI', '2025-03-10', 12_000), R('b', 'KOSDAQ', '2025-05-02', 9_000), R('c', 'KOSDAQ', '2026-03-02', 15_000),
      R('s', 'KOSDAQ', '2025-05-02', 30_000, { listingType: 'spac' })];
    const [y26, y25] = benchmarkByYear(rs, idx, '2026-12-16');
    expect(y25).toMatchObject({ year: 2025, n: 2 });
    expect(y25.avgStock).toBeCloseTo((0.2 - 0.1) / 2);
    expect(y25.avgIndex).toBeCloseTo((1.0 - 0.1) / 2);
    expect(y25.excess).toBeCloseTo(0.05 - 0.45);
    expect(y26).toMatchObject({ year: 2026, n: 1 });
    expect(y26.excess).toBeCloseTo(0.5 - -0.28);
  });
});
