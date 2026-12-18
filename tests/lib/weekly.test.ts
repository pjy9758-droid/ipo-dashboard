import { describe, it, expect } from 'vitest';
import { weekStartOf, weeklyReport } from '@/lib/weekly';
import { rec } from '../helpers/record';

describe('weekStartOf', () => {
  it('Monday of the week (Mon–Sun)', () => {
    expect(weekStartOf('2026-12-18')).toBe('2026-12-14');   // 금
    expect(weekStartOf('2026-12-14')).toBe('2026-12-14');   // 월
    expect(weekStartOf('2026-12-20')).toBe('2026-12-14');   // 일
  });
});

describe('weeklyReport (2026-12-14 ~ 12-20)', () => {
  const W = '2026-12-14';
  const rs = [
    rec({ id: 'd', name: '수요', dates: { demandForecastStart: '2026-12-09', demandForecastEnd: '2026-12-15', subscriptionStart: '2026-12-18', subscriptionEnd: '2026-12-19', listing: '2026-12-29' },
      offer: { finalPrice: 12_000, priceBandLow: 9_000, priceBandHigh: 11_000, underwriters: ['유진투자증권'] }, results: { institutionalCompetition: 900, lockupRatio: 0.2, retailCompetition: 1500 } }),
    rec({ id: 'l', name: '상장', dates: { listing: '2026-12-16' }, offer: { finalPrice: 10_000 }, prices: { firstDayClose: 18_000, latest: 15_000 } }),
    rec({ id: 'p', name: '청구', dates: { preReviewFiled: '2026-12-15' } }),
    rec({ id: 'a', name: '승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-12-17' } }),
    rec({ id: 'f', name: '신고', dates: { registrationFiled: '2026-12-18', demandForecastStart: '2026-12-22', demandForecastEnd: '2026-12-28' } }),
    rec({ id: 'x', name: '지난주', dates: { listing: '2026-12-10' }, offer: { finalPrice: 5_000 }, prices: { firstDayClose: 6_000 } }),
  ];
  const w = weeklyReport(rs, W);
  it('covers Monday to Sunday', () => expect(w).toMatchObject({ start: '2026-12-14', end: '2026-12-20' }));
  it('groups the week’s events', () => {
    expect(w.demand.map(r => r.id)).toEqual(['d']);           // 수요예측이 이번 주에 끝남
    expect(w.subscription.map(r => r.id)).toEqual(['d']);     // 청약이 이번 주에 끝남
    expect(w.listed.map(r => r.id)).toEqual(['l']);
    expect(w.preReview.map(r => r.id)).toEqual(['p']);
    expect(w.results.map(r => r.id)).toEqual(['a']);
    expect(w.filed.map(r => r.id)).toEqual(['f']);
  });
  it('lists next week’s schedule', () => {
    expect(w.next.map(e => [e.id, e.kind])).toEqual([['f', 'demand']]);   // 다음 주(12.21~27)에 시작하는 일정
  });
  it('summarises the week in numbers', () => {
    expect(w.summary).toMatchObject({ listed: 1, avgFirstDay: 0.8, demand: 1, medianInst: 900, preReview: 1, approved: 1 });
  });
});
