import { describe, it, expect } from 'vitest';
import { calendarEvents, monthWeeks, weekSegments } from '@/lib/calendar';
import { rec } from '../helpers/record';

const r = rec({ id: 'a', name: '가나', market: 'KOSDAQ', offer: { underwriters: ['유진투자증권(주)'] },
  dates: { registrationFiled: '2026-11-20', demandForecastStart: '2026-12-01', demandForecastEnd: '2026-12-07',
    subscriptionStart: '2026-12-10', subscriptionEnd: '2026-12-11', payment: '2026-12-15', listing: '2026-12-18' } });

describe('calendarEvents', () => {
  it('turns one offering into five dated events', () => {
    const ev = calendarEvents([r]);
    expect(ev.map(e => [e.kind, e.start, e.end])).toEqual([
      ['filing', '2026-11-20', '2026-11-20'], ['demand', '2026-12-01', '2026-12-07'], ['subscription', '2026-12-10', '2026-12-11'],
      ['payment', '2026-12-15', '2026-12-15'], ['listing', '2026-12-18', '2026-12-18'],
    ]);
    expect(ev[0]).toMatchObject({ id: 'a', name: '가나', market: 'KOSDAQ', brokers: ['유진투자증권(주)'] });
  });
  it('a range with only a start is one day', () => {
    const ev = calendarEvents([rec({ id: 'b', name: 'b', dates: { demandForecastStart: '2026-12-03' } })]);
    expect(ev).toEqual([expect.objectContaining({ kind: 'demand', start: '2026-12-03', end: '2026-12-03' })]);
  });
});

describe('monthWeeks', () => {
  it('Sunday-first weeks covering the month', () => {
    const w = monthWeeks(2026, 12);
    expect(w[0]).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    expect(w.at(-1)!.at(-1)).toBe('2027-01-02');
    expect(w.length).toBe(5);
  });
});

describe('weekSegments', () => {
  it('clips events to the week and stacks overlapping ones in lanes', () => {
    const week = monthWeeks(2026, 12)[0];  // 11-29 .. 12-05
    const ev = calendarEvents([r, rec({ id: 'c', name: '다라', dates: { demandForecastStart: '2026-12-02', demandForecastEnd: '2026-12-03' } })]);
    const seg = weekSegments(ev, week);
    expect(seg.map(s => [s.event.name, s.event.kind, s.col, s.span, s.lane])).toEqual([
      ['가나', 'demand', 3, 5, 0], ['다라', 'demand', 4, 2, 1],
    ]);
    expect(seg[0].continues).toBe(true);   // 12-07까지 이어짐
  });
});

describe('calendarEvents: 의무보유 해제 · 승인 만료', () => {
  it('adds lockup release days 15 days and 1, 3, 6 months after listing when institutions locked up shares', () => {
    const x = rec({ id: 'x', name: '확약사', dates: { listing: '2026-12-18' }, results: { lockupRatio: 0.32 } });
    const ev = calendarEvents([x]).filter(e => e.kind === 'unlock');
    expect(ev.map(e => [e.start, e.end, e.note])).toEqual([
      ['2027-01-02', '2027-01-02', '15일'], ['2027-01-18', '2027-01-18', '1개월'],
      ['2027-03-18', '2027-03-18', '3개월'], ['2027-06-18', '2027-06-18', '6개월'],
    ]);
  });
  it('skips lockup release days when no institution committed', () => {
    expect(calendarEvents([rec({ id: 'y', name: 'y', dates: { listing: '2026-12-18' }, results: { lockupRatio: 0 } })])
      .filter(e => e.kind === 'unlock')).toEqual([]);
  });
  it('adds the approval expiry six months after approval for companies that have not filed', () => {
    const w = rec({ id: 'w', name: '대기사', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-03-02', reviewResult: '2026-07-10' } });
    expect(calendarEvents([w])).toEqual([expect.objectContaining({ kind: 'expiry', start: '2027-01-10', end: '2027-01-10' })]);
    const filed = rec({ id: 'f', name: 'f', reviewOutcome: 'approved', dates: { reviewResult: '2026-07-10', registrationFiled: '2026-09-01' } });
    expect(calendarEvents([filed]).filter(e => e.kind === 'expiry')).toEqual([]);
  });
});
