import type { IpoRecord } from '@/lib/types';

type Partial2 = Omit<Partial<IpoRecord>, 'dates' | 'offer' | 'results' | 'prices' | 'links'> & {
  dates?: IpoRecord['dates']; offer?: Partial<IpoRecord['offer']>; results?: IpoRecord['results'];
  prices?: IpoRecord['prices']; links?: IpoRecord['links'];
};

/** 테스트용 IpoRecord 생성기. 지정하지 않은 값은 비어 있는 기본값. */
export function rec(p: Partial2 = {}): IpoRecord {
  return {
    id: p.id ?? 'x-20260101', name: p.name ?? '테스트', market: p.market ?? 'KOSDAQ',
    listingType: p.listingType ?? 'general', corpCode: p.corpCode, stockCode: p.stockCode,
    dates: p.dates ?? {}, reviewOutcome: p.reviewOutcome, track: p.track,
    offer: { underwriters: [], ...p.offer }, results: p.results ?? {}, prices: p.prices ?? {}, links: p.links ?? {}, preReview: p.preReview, financials: p.financials, profile: p.profile, statements: p.statements, offerWithdrawn: p.offerWithdrawn, postponed: p.postponed, withdrawals: p.withdrawals, formerNames: p.formerNames, merger: p.merger,
  };
}
