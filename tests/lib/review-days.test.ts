import { describe, it, expect } from 'vitest';
import { usualReviewDays } from '@/lib/review-days';
import { rec } from '../helpers/record';

describe('usualReviewDays (보통 심사 기간)', () => {
  const day = (n: number) => new Date(Date.UTC(2026, 5, 1 + n)).toISOString().slice(0, 10);
  const some = (n: number, x: object = {}) => Array.from({ length: n }, (_, i) => rec({ id: `u${i}`, listingType: 'general', market: 'KOSDAQ', reviewOutcome: 'approved', dates: { preReviewFiled: day(0), reviewResult: day(50 + i) }, ...x } as never));
  it('is the middle value of the last year of approvals, by type and market', () => {
    expect(usualReviewDays(some(11), '2026-12-25')).toEqual({ 'general KOSDAQ': 55 });
    expect(usualReviewDays([...some(11), ...some(11, { listingType: 'spac' })], '2026-12-25')).toEqual({ 'general KOSDAQ': 55, 'spac KOSDAQ': 55 });
  });
  it('says nothing for fewer than ten, for withdrawals, or for approvals over a year old', () => {
    expect(usualReviewDays(some(9), '2026-12-25')).toEqual({});
    expect(usualReviewDays(some(11, { reviewOutcome: 'withdrawn' }), '2026-12-25')).toEqual({});
    expect(usualReviewDays(some(11), '2027-12-25')).toEqual({});
  });
});
