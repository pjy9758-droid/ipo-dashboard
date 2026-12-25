import { describe, it, expect } from 'vitest';
import { mobileKey, offerSteps } from '@/lib/mobile-key';
import { rec } from '../helpers/record';

const T = '2026-12-18';
describe('mobileKey (휴대폰 목록 오른쪽 한 칸)', () => {
  it('예비심사 중: the filing date (the days are in the bar below)', () => {
    expect(mobileKey(rec({ id: 'a', dates: { preReviewFiled: '2026-10-02' } }), 'review', T)).toEqual({ main: '청구 26.10.2', sub: '' });
  });
  it('심사 결과: the result and its date, the filing date below', () => {
    expect(mobileKey(rec({ id: 'a', dates: { preReviewFiled: '2026-10-02', reviewResult: '2026-12-17' }, reviewOutcome: 'approved' }), 'result', T))
      .toEqual({ main: '승인 26.12.17', sub: '청구 26.10.2', tone: 'green' });
    expect(mobileKey(rec({ id: 'a', dates: { preReviewFiled: '2026-10-02', reviewResult: '2026-12-10' }, reviewOutcome: 'withdrawn' }), 'result', T))
      .toEqual({ main: '철회 26.12.10', sub: '청구 26.10.2', tone: 'gray' });
  });
  it('공모 대기: the same lines as 심사 결과, approval first (the expiry line is added on the screen)', () => {
    const k = (reviewResult: string) => mobileKey(rec({ id: 'a', dates: { preReviewFiled: '2026-01-02', reviewResult }, reviewOutcome: 'approved', preReview: { result: '심사 승인' } as never }), 'waiting', T);
    expect(k('2026-12-17')).toEqual({ main: '승인 26.12.17', sub: '청구 26.1.2', tone: 'green' });
    expect(k('2026-06-10')).toEqual({ main: '승인 26.6.10', sub: '청구 26.1.2', tone: 'green' });
    expect(k('2026-03-10')).toEqual({ main: '승인 26.3.10', sub: '청구 26.1.2', tone: 'green' });
  });
  it('공모 진행: until the subscription ends the price leads; the dates are in the step bar', () => {
    const d = { registrationFiled: '2026-12-01', demandForecastStart: '2026-12-15', demandForecastEnd: '2026-12-16', subscriptionStart: '2026-12-18', subscriptionEnd: '2026-12-18' }, k = (offer: object) => mobileKey(rec({ id: 'a', dates: d, offer: { underwriters: [], ...offer } }), 'now', T);
    expect(k({ priceBandLow: 5000, priceBandHigh: 6000 })).toEqual({ label: '희망공모가', main: '5,000~6,000원', sub: '' });
    expect(k({ priceBandLow: 2000, priceBandHigh: 2000 })).toEqual({ label: '희망공모가', main: '2,000원', sub: '' });
    expect(k({ priceBandLow: 5000, priceBandHigh: 6000, finalPrice: 6000 })).toEqual({ label: '공모가', main: '6,000원', sub: '밴드 상단' });
    expect(k({})).toEqual({ main: '공모가 미정', sub: '' });
    // 스팩은 신고서에 공모가 하나만 적힌다
    expect(mobileKey(rec({ id: 's', listingType: 'spac', dates: d, offer: { underwriters: [], priceBandLow: 2000 } }), 'now', T)).toEqual({ label: '공모가', main: '2,000원', sub: '' });
    expect(mobileKey(rec({ id: 'b', dates: { registrationFiled: '2026-10-19' } }), 'now', T)).toEqual({ main: '일정 미정', sub: '' });
  });
  it('공모 진행: the steps, with the next one marked, until the subscription ends', () => {
    const d = { registrationFiled: '2026-10-19', demandForecastStart: '2026-12-15', demandForecastEnd: '2026-12-16', subscriptionStart: '2026-12-21', subscriptionEnd: '2026-12-22' };
    expect(offerSteps(rec({ id: 'a', dates: d }), T)).toEqual([{ label: '수요예측', when: '26.12.15~16', state: 'done' }, { label: '청약', when: '26.12.21~22', state: 'next' }, { label: '상장', when: '미정', state: 'ahead' }]);
    expect(offerSteps(rec({ id: 'a', dates: d }), '2026-12-22')).toHaveLength(3); expect(offerSteps(rec({ id: 'a', dates: d }), '2026-12-23')).toBeUndefined();
    expect(offerSteps(rec({ id: 'b', dates: { registrationFiled: '2026-10-19' } }), T)).toBeUndefined(); expect(offerSteps(rec({ id: 'm', listingType: 'spac_merger', dates: d }), T)).toBeUndefined();
  });
  it('공모 진행: a SPAC merger has no offering steps, so the merger day is written', () => {
    const m = (merged?: string, listing?: string) => mobileKey(rec({ id: 'm', listingType: 'spac_merger', dates: { registrationFiled: '2026-09-29', listing }, merger: { merged } as never }), 'now', T);
    expect(m('2026-12-29')).toEqual({ main: '합병 26.12.29', sub: '상장 미정' });
    expect(m('2026-12-15')).toEqual({ main: '합병 26.12.15', sub: '상장 미정' });
    expect(m('2026-12-15', '2026-12-30')).toEqual({ main: '합병 26.12.15', sub: '상장 26.12.30' });
    expect(m()).toEqual({ main: '일정 미정', sub: '' });
  });
  it('공모 진행: once the subscription is done, the listing day, then the price (the competition rate is under the name)', () => {
    const r = rec({ id: 'a', dates: { subscriptionStart: '2026-12-15', subscriptionEnd: '2026-12-16', listing: '2026-12-21' },
      results: { institutionalCompetition: 83.8, retailCompetition: 1234.5 } });
    expect(mobileKey(r, 'now', T)).toEqual({ main: '상장 26.12.21', sub: '공모가 미정' });
  });
  it('상장: return against the offer price, named, with where the price landed in the band', () => {
    const r = rec({ id: 'a', dates: { listing: '2026-12-18' }, offer: { underwriters: [], finalPrice: 10_000 }, prices: { latest: 13_520 } });
    expect(mobileKey(r, 'listed', T)).toEqual({ main: '+35.2%', label: '공모가 대비', sub: '공모가 10,000원', tone: 'up' });
    r.offer.priceBandLow = 12_000; r.offer.priceBandHigh = 14_000; expect(mobileKey(r, 'listed', T).sub).toBe('공모가 10,000원 (하단 미만)');
  });
  it('상장: a listing without an offering has nothing under the main line (the date is under the name)', () => {
    expect(mobileKey(rec({ id: 'a', listingType: 'spac_merger', dates: { listing: '2026-12-18' } }), 'listed', T)).toEqual({ main: '—', sub: '' });
  });
  it('상장: on the listing day, before a close exists, says when the price comes', () => {
    const r = rec({ id: 'a', dates: { listing: T }, offer: { underwriters: [], finalPrice: 8000 } });
    expect(mobileKey(r, 'listed', T)).toEqual({ main: '장 마감 후 반영', sub: '공모가 8,000원' });
  });
});

describe('스팩합병 줄의 순서', () => {
  it('is always the merger day first and the listing day under it, whether or not the merger day has passed', () => {
    const go = (merged: string | undefined, listing?: string) => mobileKey({ listingType: 'spac_merger', dates: { listing }, offer: {}, results: {}, prices: {}, merger: { merged } } as never, 'now', '2026-12-24');
    expect(go('2026-12-18')).toEqual({ main: '합병 26.12.18', sub: '상장 미정' });
    expect(go('2026-12-29')).toEqual({ main: '합병 26.12.29', sub: '상장 미정' });
    expect(go('2026-12-18', '2027-01-05')).toEqual({ main: '합병 26.12.18', sub: '상장 27.1.5' });
    expect(go(undefined, '2027-01-05')).toEqual({ main: '합병 미정', sub: '상장 27.1.5' });
  });
});
