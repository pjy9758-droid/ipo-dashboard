import { describe, it, expect } from 'vitest';
import { weekSchedule, upcomingEvents } from '@/lib/headline';
import { rec } from '../helpers/record';

describe('weekSchedule', () => {
  const rs = [
    rec({ id: 'ga', name: '가', dates: { demandForecastStart: '2026-12-15', demandForecastEnd: '2026-12-16' } }),
    rec({ id: 'na', name: '나', dates: { subscriptionStart: '2026-12-17', subscriptionEnd: '2026-12-18', listing: '2026-12-24' } }),
    rec({ id: 'da', name: '다', dates: { listing: '2026-12-18' } }),
  ];
  it('today (Monday) through Friday, events on their start days', () => {
    const w = weekSchedule(rs, '2026-12-14');
    expect(w.map(d => d.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
    expect(w[1].events).toEqual([{ id: 'ga', name: '가', kind: '수요예측' }]);
    expect(w[3].events).toEqual([{ id: 'na', name: '나', kind: '청약' }]);
    expect(w[4].events).toEqual([{ id: 'da', name: '다', kind: '상장' }]);
  });
  it('mid-week still shows the whole week from Monday, past days included', () => {
    const w = weekSchedule(rs, '2026-12-17');
    expect(w.map(d => d.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
    expect(w[1].events).toEqual([{ id: 'ga', name: '가', kind: '수요예측' }]);
  });
  it('on a weekend shows next Monday–Friday', () =>
    expect(weekSchedule(rs, '2026-12-12').map(d => d.date)[0]).toBe('2026-12-14'));
  it('upcoming events after today, sorted', () => {
    expect(upcomingEvents(rs, '2026-12-17')[0]).toEqual({ date: '2026-12-17', id: 'na', name: '나', kind: '청약' });
  });
});
