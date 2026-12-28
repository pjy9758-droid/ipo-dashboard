import { describe, it, expect } from 'vitest';
import { currentStage } from '@/lib/stage';
import { rec } from '../helpers/record';

const T = '2026-12-14';
describe('currentStage', () => {
  it('withdrawn wins over any dates', () => {
    expect(currentStage(rec({ reviewOutcome: 'withdrawn', dates: { registrationFiled: '2026-11-01' } }), T)).toBe('withdrawn');
  });
  it('rejected', () => expect(currentStage(rec({ reviewOutcome: 'rejected' }), T)).toBe('rejected'));
  it('listed on the listing day', () => expect(currentStage(rec({ dates: { listing: T } }), T)).toBe('listed'));
  it('a planned listing date does not override demand forecast (KIND fills it at filing)', () =>
    expect(currentStage(rec({ dates: { registrationFiled: '2026-11-20', demandForecastStart: '2026-12-08', listing: '2026-12-29', subscriptionStart: '2026-12-17', subscriptionEnd: '2026-12-18' } }), T)).toBe('demand_forecast'));
  it('listing scheduled when only a future listing date exists (e.g. transfer listing)', () =>
    expect(currentStage(rec({ reviewOutcome: 'approved', dates: { listing: '2026-12-22' } }), T)).toBe('listing_scheduled'));
  it('listing scheduled after subscription ends even without a listing date', () =>
    expect(currentStage(rec({ dates: { subscriptionStart: '2026-12-10', subscriptionEnd: '2026-12-11' } }), T)).toBe('listing_scheduled'));
  it('스팩합병은 합병기일이 지나면 신고서 단계가 아니라 상장을 기다리는 단계다', () => {
    const m = (merged: string) => rec({ listingType: 'spac_merger', reviewOutcome: 'approved', dates: { registrationFiled: '2026-09-29' }, merger: { merged } } as never);
    expect(currentStage(m('2026-12-13'), T)).toBe('listing_scheduled'); expect(currentStage(m(T), T)).toBe('filed'); expect(currentStage(m('2026-12-20'), T)).toBe('filed');
  });
  it('subscription on its last day', () =>
    expect(currentStage(rec({ dates: { subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15' } }), '2026-12-15')).toBe('subscription'));
  it('demand forecast once started', () =>
    expect(currentStage(rec({ dates: { registrationFiled: '2026-11-20', demandForecastStart: '2026-12-14', subscriptionStart: '2026-12-18' } }), T)).toBe('demand_forecast'));
  it('filed before demand forecast starts', () =>
    expect(currentStage(rec({ dates: { registrationFiled: '2026-11-20', demandForecastStart: '2026-12-20' } }), T)).toBe('filed'));
  it('approved', () => expect(currentStage(rec({ reviewOutcome: 'approved', dates: { preReviewFiled: '2026-06-01' } }), T)).toBe('approved'));
  it('pre_review by default', () => expect(currentStage(rec({ dates: { preReviewFiled: '2026-12-01' } }), T)).toBe('pre_review'));
});

describe('withdrawn offering', () => {
  it('a filing with a 철회신고서 is withdrawn, not still filed', () => {
    expect(currentStage(rec({ dates: { registrationFiled: '2016-07-15' }, offerWithdrawn: true }), '2026-12-16')).toBe('withdrawn');
    expect(currentStage(rec({ dates: { registrationFiled: '2016-07-15' } }), '2026-12-16')).toBe('filed');
  });
});

import { approvalOf } from '@/lib/stage';
describe('승인 효력: KIND 상태를 따른다', () => {
  const a = (result: string | undefined, reviewResult = '2026-06-01') => rec({ reviewOutcome: 'approved', dates: { reviewResult }, ...(result ? { preReview: { sponsors: [], result } } : {}) });
  it('inside 6 months it is in force', () => { expect(approvalOf(a('심사 승인'), '2026-12-01')).toEqual({ until: '2026-12-01', state: 'valid' }); });
  it('past 6 months but still 심사 승인 on KIND: kept, first as being checked, then as extended up to a year', () => {
    expect(approvalOf(a('심사 승인'), '2026-12-10')).toEqual({ until: '2026-12-01', state: 'checking' });
    expect(approvalOf(a('심사 승인'), '2026-12-20')).toEqual({ until: '2027-06-01', state: 'extended' });
    expect(approvalOf(a('심사 승인'), '2027-06-02')).toBeUndefined();
  });
  it('expired, already listed or unknown on KIND is dropped', () => {
    expect(approvalOf(a('승인효력기간 만료'), '2026-11-01')).toBeUndefined();
    expect(approvalOf(a('상장 승인'), '2026-11-01')).toBeUndefined();
    expect(approvalOf(a(undefined), '2026-12-10')).toBeUndefined();
    expect(approvalOf(a(undefined), '2026-11-01')?.state).toBe('valid');
  });
});
