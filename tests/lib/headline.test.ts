import { describe, it, expect } from 'vitest';
import { makeHeadline, weekSchedule, upcomingEvents } from '@/lib/headline';
import { rec } from '../helpers/record';

describe('makeHeadline', () => {
  it('ongoing demand forecasts and subscriptions', () =>
    expect(makeHeadline({ demand_forecast: 5, subscription: 3 }, [])).toEqual({ parts: ['이번 주 ', '수요예측 5곳', ', ', '청약 3곳', ' 진행 중'] }));
  it('only subscriptions', () =>
    expect(makeHeadline({ demand_forecast: 0, subscription: 2 }, []).parts.join('')).toBe('지금 청약 2곳 진행 중'));
  it('nothing ongoing → next event', () =>
    expect(makeHeadline({ demand_forecast: 0, subscription: 0 }, [{ date: '2026-12-22', id: 'x', name: '가나다', kind: '상장' }]).parts.join(''))
      .toBe('다음 일정: 12월 22일 가나다 상장'));
  it('nothing at all', () =>
    expect(makeHeadline({ demand_forecast: 0, subscription: 0 }, []).parts.join('')).toBe('진행 중인 공모 일정 없음'));
});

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
  it('on a weekend shows next Monday–Friday', () =>
    expect(weekSchedule(rs, '2026-12-12').map(d => d.date)[0]).toBe('2026-12-14'));
  it('upcoming events after today, sorted', () => {
    expect(upcomingEvents(rs, '2026-12-17')[0]).toEqual({ date: '2026-12-17', id: 'na', name: '나', kind: '청약' });
  });
});
