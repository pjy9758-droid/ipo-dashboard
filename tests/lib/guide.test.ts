import { describe, it, expect } from 'vitest';
import { guideStats, subscriptions, depositFor } from '@/lib/guide';
import { rec } from '../helpers/record';

const g = (id: string, dates: object, extra: object = {}) => rec({ id, name: id, dates, ...extra } as never);
const rs = [
  g('끝난곳', { subscriptionStart: '2026-12-09', subscriptionEnd: '2026-12-10', refund: '2026-12-14', listing: '2026-12-18' }, { offer: { finalPrice: 10000 }, prices: { firstDayClose: 28000 }, results: { retailCompetition: 5 } }),
  g('떨어진곳', { subscriptionStart: '2026-10-01', subscriptionEnd: '2026-10-02', payment: '2026-10-06', listing: '2026-10-12' }, { offer: { finalPrice: 10000 }, prices: { firstDayClose: 9000 }, results: { retailCompetition: 101 } }),
  g('작년곳', { subscriptionStart: '2025-12-09', subscriptionEnd: '2025-12-10', listing: '2025-12-18' }, { offer: { finalPrice: 10000 }, prices: { firstDayClose: 9000 } }),
  g('다음달', { subscriptionStart: '2027-01-21', subscriptionEnd: '2027-01-22' }, { offer: { priceBandLow: 5000, priceBandHigh: 6000 } }),
  g('철회곳', { subscriptionStart: '2027-01-25', subscriptionEnd: '2027-01-26' }, { offerWithdrawn: true, reviewOutcome: 'withdrawn' }),
  g('합병곳', { listing: '2026-12-01' }, { listingType: 'spac_merger' })];

describe('청약 안내의 일정', () => {
  it('open and coming subscriptions first by date, then the ones closed in the last 30 days, newest first', () => {
    const s = subscriptions(rs, '2026-12-24');
    expect(s.coming.map(r => r.name)).toEqual(['다음달']); expect(s.closed.map(r => r.name)).toEqual(['끝난곳']);
    expect(subscriptions(rs, '2027-01-22').coming.map(r => r.name)).toEqual(['다음달']);   // 마지막 날까지는 청약할 수 있다
    expect(subscriptions(rs, '2027-01-23').coming).toEqual([]);
  });
});
describe('올해 숫자', () => {
  it('counts this year general listings from their own dates and prices', () => {
    expect(guideStats(rs, '2026-12-24')).toEqual({ year: 2026, listed: 2, below: 1, twoDays: 2, withDays: 2, refundMin: 4, refundMax: 4, medianRetail: 53 });
  });
});
describe('증거금', () => { it('is half of price times shares', () => { expect(depositFor(8000, 10)).toBe(40000); }); });
