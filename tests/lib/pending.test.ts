import { describe, it, expect } from 'vitest';
import { pending } from '@/lib/pending';
import { rec } from '../helpers/record';
const T = '2026-12-26';
describe('아직 정해지지 않은 값은 언제 나오는지 적는다', () => {
  it('names the step and its date when the date is known', () => {
    const w = pending(rec({ id: 'a', listingType: 'general', dates: { preReviewFiled: '2026-07-01', registrationFiled: '2026-12-01', demandForecastEnd: '2027-01-08', subscriptionEnd: '2027-01-14', listing: '2027-01-22' } }), T);
    expect(w('price')).toEqual(['수요예측 후 확정', '27.1.8']); expect(w('demand')).toEqual(['수요예측 후 공개', '27.1.8']); expect(w('sub')).toEqual(['청약 후 공개', '27.1.14']); expect(w('list')).toEqual(['상장 후 공개', '27.1.22']);
    expect(w('filing')).toEqual(['미확인']);
  });
  it('names the step alone before the filing', () => { const w = pending(rec({ id: 'b', listingType: 'general', dates: { preReviewFiled: '2026-11-01' } }), T); expect(w('filing')).toEqual(['신고서 제출 후 공개']); expect(w('price')).toEqual(['수요예측 후 확정']); });
  it('says 미확인 once that day has passed', () => { expect(pending(rec({ id: 'c', listingType: 'general', dates: { registrationFiled: '2026-11-01', demandForecastEnd: '2026-12-20' } }), T)('demand')).toEqual(['미확인']); });
  it('stays silent for listed companies, companies that stopped, and listings without an offering', () => {
    for (const x of [{ dates: { listing: '2026-12-01' } }, { reviewOutcome: 'withdrawn' }, { reviewOutcome: 'rejected' }, { offerWithdrawn: true }, { listingType: 'relisting' }]) expect(pending(rec({ id: 'd', listingType: 'general', dates: {}, ...x } as never), T)('price')).toBeUndefined();
  });
});
