import { describe, expect, it } from 'vitest';
import { homeRecords } from '@/lib/page-records';
import type { IpoRecord } from '@/lib/types';

const r = (id: string, dates: IpoRecord['dates'], x: Partial<IpoRecord> = {}) => ({ id, name: id, market: 'kosdaq', listingType: 'general', dates, offer: { underwriters: ['가증권'] }, results: {}, prices: {}, ...x }) as IpoRecord;
describe('월별 예비심사 막대를 눌러 여는 회사', () => {
  it('해가 바뀌어도 최근 12개월에 청구했거나 결과가 나온 회사는 이름과 주관사까지 보낸다', () => {
    const got = homeRecords([r('작년청구', { preReviewFiled: '2026-06-10', reviewResult: '2026-08-10' }, { reviewOutcome: 'rejected' }), r('오래전', { preReviewFiled: '2026-01-10', reviewResult: '2026-04-10' }, { reviewOutcome: 'rejected' })], '2027-05-20');
    expect(got.map(x => [x.id, x.name, x.offer.underwriters.length])).toEqual([['작년청구', '작년청구', 1], ['오래전', '', 0]]);
  });
});
