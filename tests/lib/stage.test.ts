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
