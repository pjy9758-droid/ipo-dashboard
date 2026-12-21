import { describe, it, expect } from 'vitest';
import { applyLive } from '@/lib/live-prices';
import { rec } from '../helpers/record';

describe('applyLive', () => {
  const A = rec({ id: 'a', name: '인터엑스', dates: { listing: '2026-12-21' }, prices: { firstDayClose: 21000 } });
  const B = rec({ id: 'b', name: '다른날', dates: { listing: '2026-12-18' }, prices: { firstDayClose: 9000 } });
  it('puts the intraday price in firstDayClose with the time label', () => {
    const [a, b] = applyLive([A, B], { date: '2026-12-21', at: '14:20', final: false, byId: { a: 21750, b: 1 } });
    expect(a.prices).toMatchObject({ firstDayClose: 21750, liveAt: '14:20' });
    expect(b.prices.firstDayClose).toBe(9000);   // 다른 날 상장은 그대로
  });
  it('after the close it is the first-day close, with no label', () => {
    const [a] = applyLive([A], { date: '2026-12-21', at: '15:40', final: true, byId: { a: 21900 } });
    expect(a.prices.firstDayClose).toBe(21900);
    expect(a.prices.liveAt).toBeUndefined();
  });
  it('leaves records alone with no live file', () => {
    expect(applyLive([A], null)[0]).toBe(A);
  });
});
