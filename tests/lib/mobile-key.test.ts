import { describe, it, expect } from 'vitest';
import { mobileKey } from '@/lib/mobile-key';
import { rec } from '../helpers/record';

const T = '2026-12-18';
describe('mobileKey (휴대폰 목록 오른쪽 한 칸)', () => {
  it('예비심사 중: filing date and days waited', () => {
    expect(mobileKey(rec({ id: 'a', dates: { preReviewFiled: '2026-10-02' } }), 'review', T)).toEqual({ main: '77일째', sub: '청구 26.10.2' });
  });
  it('심사 결과: the result and its date, the filing date below', () => {
    expect(mobileKey(rec({ id: 'a', dates: { preReviewFiled: '2026-10-02', reviewResult: '2026-12-17' }, reviewOutcome: 'approved' }), 'result', T))
      .toEqual({ main: '승인 12.17', sub: '청구 26.10.2', tone: 'green' });
    expect(mobileKey(rec({ id: 'a', dates: { preReviewFiled: '2026-10-02', reviewResult: '2026-12-10' }, reviewOutcome: 'withdrawn' }), 'result', T))
      .toEqual({ main: '철회 12.10', sub: '청구 26.10.2', tone: 'gray' });
  });
  it('공모 대기: days left on the approval', () => {
    expect(mobileKey(rec({ id: 'a', dates: { preReviewFiled: '2026-10-02', reviewResult: '2026-12-17' }, reviewOutcome: 'approved' }), 'waiting', T))
      .toEqual({ main: '만료 D-181', sub: '승인 26.12.17' });
  });
  it('공모 진행: the next step still ahead', () => {
    const r = rec({ id: 'a', dates: { registrationFiled: '2026-12-01', demandForecastStart: '2026-12-15', demandForecastEnd: '2026-12-16', subscriptionStart: '2026-12-22', subscriptionEnd: '2026-12-23', listing: '2026-12-31' } });
    expect(mobileKey(r, 'now', T)).toEqual({ main: '청약 12.22~23', sub: '다음 일정' });
    expect(mobileKey(r, 'now', '2026-12-24')).toEqual({ main: '상장 12.31', sub: '다음 일정' });
  });
  it('공모 진행: once retail subscription is done, the retail competition (not institutional) and the listing day', () => {
    const r = rec({ id: 'a', dates: { subscriptionStart: '2026-12-15', subscriptionEnd: '2026-12-16', listing: '2026-12-21' },
      results: { institutionalCompetition: 83.8, retailCompetition: 1234.5 } });
    expect(mobileKey(r, 'now', T)).toEqual({ main: '1,234.5:1', sub: '일반, 상장 12.21' });
  });
  it('상장: return against the offer price, with the listing date', () => {
    const r = rec({ id: 'a', dates: { listing: '2026-12-18' }, offer: { underwriters: [], finalPrice: 10_000 }, prices: { latest: 13_520 } });
    expect(mobileKey(r, 'listed', T)).toEqual({ main: '+35.2%', sub: '상장 12.18', tone: 'up' });
  });
});
