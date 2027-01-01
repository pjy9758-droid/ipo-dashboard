import { describe, it, expect } from 'vitest';
import { cleanRecords, cleanHoldings, offeredShares } from '@/lib/clean';
import { rec } from '../helpers/record';

const one = (r: Parameters<typeof rec>[0], corps: { name: string; listed: string }[] = []) => cleanRecords([rec(r)], corps)[0];
describe('cleanRecords: 원문 오타와 잘못 분류된 기록 바로잡기', () => {
  it('a 2,000원 offer without a band top is a SPAC that now carries the merged company\'s name', () => {
    expect(one({ id: 'a', listingType: 'general', track: 'general', dates: { listing: '2019-01-01' }, offer: { finalPrice: 2000, priceBandLow: 2000 } })).toMatchObject({ listingType: 'spac' });
    expect(one({ id: 'a', listingType: 'general', track: 'general', dates: {}, offer: { finalPrice: 2000 } }).track).toBeUndefined();
    expect(one({ id: 'b', listingType: 'general', dates: {}, offer: { finalPrice: 2000, priceBandLow: 1800, priceBandHigh: 2000 } }).listingType).toBe('general');
  });
  it('공모 없이 주식이전으로 상장한 우리금융지주는 일반 상장이 아니라 재상장이다. 다른 회사는 공모가가 비어도 그대로 둔다', () => {
    const w = one({ id: 'ne004285d-20190114', name: '우리금융지주', listingType: 'general', track: 'general', dates: { listing: '2019-02-13' } });
    expect(w).toMatchObject({ listingType: 'relisting', dates: { listing: '2019-02-13' } }); expect(w.track).toBeUndefined();
    expect(one({ id: 'x', listingType: 'general', dates: { listing: '2019-02-13' } }).listingType).toBe('general');
  });
  it('fills the listing day of an approved SPAC merger from the KIND listed-company list', () => {
    const m = (type: string, listed: string) => one({ id: 'm', name: '비스토스', listingType: 'spac_merger', reviewOutcome: 'approved', dates: { preReviewFiled: '2022-03-01', reviewResult: '2022-06-27' }, preReview: { sponsors: [], result: '심사 승인', type } }, [{ name: '(주)비스토스', listed }]).dates.listing;
    expect(m('스팩 소멸합병', '2022-10-18')).toBe('2022-10-18');
    expect(m('스팩 소멸합병', '2021-10-18')).toBeUndefined();       // 승인보다 앞이면 다른 상장
    expect(m('스팩 소멸합병', '2024-10-18')).toBeUndefined();
    expect(m('스팩 존속합병', '2022-10-18')).toBeUndefined();       // 존속합병은 목록의 날이 스팩 상장일
  });
  it('drops an institutional rate that cannot be right, and keeps the rest', () => {
    const c = (x: number) => one({ id: 'c', dates: {}, results: { institutionalCompetition: x } }).results.institutionalCompetition;
    expect([c(77173), c(0), c(0.92), c(2500)]).toEqual([undefined, undefined, 0.92, 2500]);
  });
  it('drops a 100% lock-up ratio: thousands of bidders never all commit', () => {
    const l = (x: number) => one({ id: 'o', dates: {}, results: { lockupRatio: x } }).results.lockupRatio;
    expect([l(1), l(0.97), l(0)]).toEqual([undefined, 0.97, 0]);
  });
  it('fixes a band typed ten times too big, and drops a band bottom above its top', () => {
    expect(one({ id: 'd', dates: {}, offer: { priceBandLow: 146000, priceBandHigh: 165000, finalPrice: 15000 } }).offer).toMatchObject({ priceBandLow: 14600, priceBandHigh: 16500 });
    expect(one({ id: 'e', dates: {}, offer: { priceBandLow: 1136000, priceBandHigh: 136000, finalPrice: 136000 } }).offer.priceBandLow).toBeUndefined();
    expect(one({ id: 'f', dates: {}, offer: { priceBandLow: 37000, priceBandHigh: 45000, finalPrice: 20000 } }).offer.priceBandLow).toBe(37000);
  });
  it('drops dates that contradict each other', () => {
    const d = one({ id: 'g', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2021-04-27', reviewResult: '2021-10-15', demandForecastStart: '2021-08-19', demandForecastEnd: '2021-02-20', subscriptionStart: '2021-08-24', subscriptionEnd: '2021-08-25', registrationFiled: '2021-12-01', listing: '2021-09-03' } });
    expect(d.dates).toEqual({ demandForecastStart: '2021-08-19', subscriptionStart: '2021-08-24', subscriptionEnd: '2021-08-25', listing: '2021-09-03' });
    expect(d.reviewOutcome).toBeUndefined();
  });
  it('a company that did list is not shown as withdrawn, and a withdrawn SPAC merger has no listing of its own', () => {
    expect(one({ id: 'j', offerWithdrawn: true, dates: { listing: '2016-11-18' }, prices: { firstDayClose: 35900 } }).offerWithdrawn).toBeUndefined();
    const m = one({ id: 'k', listingType: 'spac_merger', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2018-05-03', reviewResult: '2018-07-24', listing: '2019-12-03' }, prices: { firstDayClose: 2100 } });
    expect(m.dates.listing).toBeUndefined(); expect(m.prices).toEqual({});
  });
  it('underwritten amounts are scaled to the final offer amount (the filing uses the price before the demand forecast)', () => {
    const syn = one({ id: 'l', dates: {}, offer: { finalPrice: 15000, amountKrw: 30000, syndicate: [{ name: 'A', role: '대표', amount: 15000, shares: 1 }, { name: 'B', role: '인수', amount: 5000, shares: 1 }] } }).offer.syndicate!;
    expect(syn.map(m => m.amount)).toEqual([22500, 7500]);
    expect(syn.map(m => m.shares)).toEqual([2, 1]);
    const part = one({ id: 'm', dates: {}, offer: { finalPrice: 15000, amountKrw: 30000, syndicate: [{ name: 'A', amount: 15000 }, { name: 'B' }] } }).offer.syndicate!;
    expect(part.map(m => m.amount)).toEqual([15000, undefined]);     // 한 곳이라도 비면 나눌 수 없어 그대로
    const before = one({ id: 'n', dates: {}, offer: { amountKrw: 30000, syndicate: [{ name: 'A', amount: 15000 }] } }).offer.syndicate!;
    expect(before[0].amount).toBe(15000);                            // 확정가가 나오기 전
  });
  it('a holding whose total is really the price of one share gets shares × price', () => {
    const h = { recordId: 'x', company: '마키나락스', broker: '미래', kind: 'obligation' as const, source: '' };
    expect(cleanHoldings([{ ...h, shares: 66666, pricePerShare: 15000, amountKrw: 15000 }])[0].amountKrw).toBe(999990000);
    expect(cleanHoldings([{ ...h, shares: 66666, pricePerShare: 15000, amountKrw: 999990000 }])[0].amountKrw).toBe(999990000);
  });
  it('offered shares follow the final amount, not the first filing', () => {
    expect(offeredShares(rec({ id: 'h', dates: {}, offer: { shares: 2200000, finalPrice: 6000, amountKrw: 12000000000 } }))).toBe(2000000);
    expect(offeredShares(rec({ id: 'i', dates: {}, offer: { shares: 2200000 } }))).toBe(2200000);
  });
});

describe('상장 승인인데 상장일이 빈 회사', () => {
  const r = (listingType: 'relisting' | 'spac_merger', type: string, result = '상장 승인') => rec({ id: 'n', name: '네오뷰', listingType, reviewOutcome: 'approved', dates: { reviewResult: '2026-03-12' }, preReview: { sponsors: [], result, type } });
  const corps = [{ name: '네오뷰', listed: '2026-07-27' }], day = (x: ReturnType<typeof r>) => cleanRecords([x], corps)[0].dates.listing;
  it('takes the day from the listed-company list, but not for a surviving-SPAC merger or before KIND says listed', () => {
    expect(day(r('relisting', '재상장'))).toBe('2026-07-27');
    expect(day(r('relisting', '재상장', '심사 승인'))).toBeUndefined();
    expect(day(r('spac_merger', '스팩 존속합병'))).toBeUndefined();
  });
  it('연도를 잘못 적은 수요예측일은 청약한 해로 고치고, 수요예측보다 늦은 신고서 제출일은 뺀다', () => {
    const d = one({ id: 'kr', dates: { registrationFiled: '2022-01-19', demandForecastStart: '2020-02-21', demandForecastEnd: '2020-02-22', subscriptionStart: '2022-03-02', listing: '2022-03-28' } }).dates;
    expect([d.demandForecastStart, d.demandForecastEnd]).toEqual(['2022-02-21', '2022-02-22']);
    expect(one({ id: 'og', dates: { registrationFiled: '2016-10-24', demandForecastStart: '2016-10-20', subscriptionStart: '2016-10-26', listing: '2016-11-04' } }).dates.registrationFiled).toBeUndefined();
  });
  it('회사 이름의 (주), ㈜, 주식회사는 뗀다', () => { expect(['(주)태석광학', '(주) 이녹스에코엠', '호전실업㈜', '에스지이주식회사', '주식회사 가나', '주성엔지니어링'].map(name => one({ id: name, name }).name)).toEqual(['태석광학', '이녹스에코엠', '호전실업', '에스지이', '가나', '주성엔지니어링']); });
});

describe('요약 재무제표의 이상한 값', () => {
  const r = (statements: object[], results = {}) => cleanRecords([{ id: 'a', name: '가', listingType: 'general', dates: { listing: '2024-01-02' }, offer: {}, prices: {}, results, statements } as never])[0];
  it('단위를 잘못 읽었거나 여러 칸이 붙어 자산이 부채와 자본의 합과 다르면 그 해를 비운다 (에코프로비엠, 애경산업)', () => {
    expect(r([{ year: 2018, assets: 220771, liabilities: 102930, equity: 117780, revenue: 6289795012438291 }]).statements).toBeUndefined();
    expect(r([{ year: 2015, assets: 1, liabilities: 1, equity: 0, revenue: 1 }]).statements).toBeUndefined();
    expect(r([{ year: 2023, assets: 50000, liabilities: 20000, equity: 30001, revenue: 41000 }, { year: 2022, assets: 5, liabilities: 534, equity: 529 }]).statements).toEqual([{ year: 2023, assets: 50000, liabilities: 20000, equity: 30001, revenue: 41000 }]);
  });
  it('신청가격 분포가 모두 0이면 비운다 (엔에이치스팩25호)', () => expect(r([], { bids: { above: 0, top: 0, within: 0, bottom: 0, below: 0 } }).results.bids).toBeUndefined());
});
