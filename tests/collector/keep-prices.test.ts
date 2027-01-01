import { describe, expect, it } from 'vitest';
import { keepPrices } from '../../collector/run';
import { loadRecords } from '../../src/lib/data';

// 휴장일 아침 KIND는 현재가 칸에 첫날 종가를 주고 1개월~1년 뒤 주가를 비워 준다 (2026-12-25, 2027-01-01에 178곳의 현재가가 틀어졌다)
const old = [
  { name: '가', listing: '2025-03-20', firstDayClose: 26400, month1: 42700, latest: 18990, latestDate: '2026-12-30' },
  { name: '나', listing: '2025-05-20', firstDayClose: 9000, month1: 8000, latest: 7000, latestDate: '2026-12-30' },
  { name: '다', listing: '2026-12-24', firstDayClose: 5000, latest: 5100, latestDate: '2026-12-30' },
];
const holiday = [
  ...old.map(({ name, listing, firstDayClose }) => ({ name, listing, firstDayClose, latest: firstDayClose, latestDate: '2026-12-30' })),
  { name: '라', listing: '2026-12-29', firstDayClose: 3000, latest: 3000, latestDate: '2026-12-30' },
];

describe('휴장일에 받은 주가', () => {
  it('지난 주가가 통째로 비어 오면 앞서 받은 값을 지킨다', () => {
    const got = keepPrices(old, holiday);
    expect(got.slice(0, 3)).toEqual(old);
  });
  it('그날 처음 본 회사는 첫날 종가만 쓰고 현재가는 비워 둔다', () => {
    expect(keepPrices(old, holiday)[3]).toEqual({ name: '라', listing: '2026-12-29', firstDayClose: 3000 });
  });
  it('보통 날에는 새로 받은 값을 그대로 쓴다', () => {
    const next = old.map(x => ({ ...x, latest: x.latest + 100, latestDate: '2027-01-04' }));
    expect(keepPrices(old, next)).toEqual(next);
  });
  it('한 곳만 비어 오면 그 날 자료를 믿는다', () => {
    const next = [{ name: '가', listing: '2025-03-20', firstDayClose: 26400, latest: 19000, latestDate: '2027-01-04' }, { ...old[1], latest: 7100 }, old[2]];
    expect(keepPrices(old, next)).toEqual(next);
  });
  it.skipIf(process.env.SKIP_DATA_CHECK)('모은 자료에 현재가가 첫날 종가와 똑같은 회사가 무더기로 있지 않다', () => {
    const r = loadRecords().filter(x => (x.dates.listing ?? '') >= '2025' && x.prices.latest && x.prices.firstDayClose);
    expect(r.filter(x => x.prices.latest === x.prices.firstDayClose).length / r.length).toBeLessThan(0.1);
  });
});
