import { describe, it, expect } from 'vitest';
import { applyMergers, type Merger } from '@/lib/spac-merger';
import { rec } from '../helpers/record';
const M = (o: Partial<Merger>): Merger => ({ co: '휴럼', spac: '엔에이치기업인수목적16호', keep: 'spac', corpCode: '01453670', stockCode: '353190', rcept: '20210526000297', listing: '2021-07-27', ...o });
const R = (o = {}) => rec({ id: 'h', name: '휴럼', listingType: 'spac_merger', reviewOutcome: 'approved', dates: { preReviewFiled: '2021-01-29', reviewResult: '2021-05-06' }, links: {}, ...o });
describe('applyMergers', () => {
  it('drops the business and homepage left over from the SPAC, and fills the company value from the new shares', () => {
    const go = (o: Partial<Merger>) => applyMergers([R()], [M(o)], '2026-12-23')[0].merger!;
    for (const w of ['기업인수합병', '기업 인수 및 합병', '기업인수', '기업인수목적회사', '금융 지원 서비스(SPAC)']) expect(go({ info: { products: w, homepage: '없음', ceo: '김' } }).info).toEqual({ ceo: '김' });
    expect(go({ info: { products: '방산제품', homepage: 'www.a.kr' } }).info).toEqual({ products: '방산제품', homepage: 'www.a.kr' });
    expect(go({ newShares: 26000440, spacPrice: 2000, coPrice: 8100 }).value).toBe(52000880000);
    expect(go({ newShares: 26000440, spacPrice: 2000, value: 5 }).value).toBe(5);
    expect(go({ keep: 'co', newShares: 10, spacPrice: 2000 }).value).toBeUndefined();
  });
  it('adds the merger, listing day, stock code and filing link', () => {
    const [r] = applyMergers([R()], [M({ filed: '2021-05-24' })], '2026-12-23');
    expect(r).toMatchObject({ corpCode: '01453670', stockCode: '353190', merger: { spac: '엔에이치기업인수목적16호' } });
    expect(r.dates).toMatchObject({ listing: '2021-07-27', registrationFiled: '2021-05-24' }); expect(r.links.dart).toContain('20210526000297');
  });
  it('keeps a listing day already known, and gives none to a merger that was not approved', () => {
    expect(applyMergers([R({ dates: { preReviewFiled: '2021-01-29', listing: '2021-07-28' } })], [M({})], '2026-12-23')[0].dates.listing).toBe('2021-07-28');
    expect(applyMergers([R({ reviewOutcome: 'withdrawn' })], [M({})], '2026-12-23')[0].dates.listing).toBeUndefined();
  });
  it('a company KIND spells differently is still matched', () => {
    expect(applyMergers([R({ name: '알트', dates: { preReviewFiled: '2021-01-29' } })], [M({ co: '에이엘티' })], '2026-12-23')[0].merger).toBeDefined();
  });
  it('KIND page: its listing day is final, its overview is added even when no filing was found', () => {
    const kind = { 'https://k/1': { listing: '2021-07-29', profile: { ceo: '김대표' }, industry: '식품' } };
    const [a, b] = applyMergers([R({ links: { kind: 'https://k/1' } }), R({ links: { kind: 'https://k/1' } })], [M({})], '2026-12-23', kind);
    expect(a.dates.listing).toBe('2021-07-29'); expect(b.profile?.ceo).toBe('김대표'); expect(a.financials?.industry).toBe('식품');
    expect(applyMergers([R({ name: '없는곳', links: { kind: 'https://k/1' } })], [], '2026-12-23', kind)[0].dates.listing).toBe('2021-07-29');
    expect(applyMergers([R({ reviewOutcome: 'withdrawn', links: { kind: 'https://k/1' } })], [], '2026-12-23', kind)[0].dates.listing).toBeUndefined();
  });
  it('uses the filing that followed this review, not an earlier or later attempt; other listing types are untouched', () => {
    expect(applyMergers([R()], [M({ rcept: '20180101000001' }), M({ rcept: '20240101000001' })], '2026-12-23')[0].merger).toBeUndefined();
    const g = R({ listingType: 'general' }); expect(applyMergers([g], [M({})], '2026-12-23')[0]).toBe(g);
  });
});
