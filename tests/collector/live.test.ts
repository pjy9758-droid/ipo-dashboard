import { describe, it, expect } from 'vitest';
import { liveSnapshot, todaysListings } from '../../collector/sources/live';
import { rec } from '../helpers/record';

const A = rec({ id: 'a', name: '인터엑스', dates: { listing: '2026-12-21' } });
const B = rec({ id: 'b', name: '어제상장', dates: { listing: '2026-12-18' } });
const C = rec({ id: 'c', name: '(주)오늘둘', dates: { listing: '2026-12-21' } });

describe('todaysListings', () => {
  it('picks only records listing today (KST)', () => {
    expect(todaysListings([A, B, C], new Date('2026-12-21T00:30:00Z')).map(r => r.id)).toEqual(['a', 'c']);
    expect(todaysListings([A, B, C], new Date('2026-12-20T14:00:00Z'))).toEqual([]);   // KST 12-20 23:00
  });
});

describe('liveSnapshot', () => {
  const rows = [
    { name: '인터엑스', listing: '2026-12-21', firstDayClose: 21750 },
    { name: '오늘둘', listing: '2026-12-21' },                 // 아직 시세 없음
    { name: '어제상장', listing: '2026-12-18', firstDayClose: 9000 },
  ];
  it('keeps today’s prices by record id, with the KST time and not final during the session', () => {
    expect(liveSnapshot([A, B, C], rows, new Date('2026-12-21T05:20:00Z'))).toEqual({ date: '2026-12-21', at: '14:20', final: false, byId: { a: 21750 } });
  });
  it('is final from 15:30 KST (the close)', () => {
    expect(liveSnapshot([A, B, C], rows, new Date('2026-12-21T06:40:00Z')).final).toBe(true);
  });
});
