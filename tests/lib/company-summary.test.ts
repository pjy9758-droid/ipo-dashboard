import { describe, it, expect } from 'vitest';
import { companySummary, isThin } from '@/lib/company-summary';
import { rec } from '../helpers/record';
const T = '2026-12-24', R = (x: object) => rec({ id: 'x', name: '바로팜', market: 'KOSDAQ', ...x } as never);
const full = R({ track: 'tech', dates: { preReviewFiled: '2026-04-30', registrationFiled: '2026-09-08', listing: '2026-11-11' }, offer: { underwriters: ['미래에셋증권 주식회사'], finalPrice: 16400, priceBandLow: 16400, priceBandHigh: 20200, amountKrw: 29_192_000_000 },
  results: { institutionalCompetition: 152.36, retailCompetition: 19.27 }, prices: { firstDayClose: 11780 }, profile: { mainProducts: '약국 통합 플랫폼' }, financials: { industry: '기타 정보 서비스업', revenue: 96724, netIncome: -9679 } });

describe('회사 요약 문장', () => {
  it('a listed company: when, what, price, demand and first day, from its own numbers', () => {
    const t = companySummary(full, T);
    for (const x of ['바로팜은 2026년 11월 11일 코스닥에 기술특례로 상장한', '기타 정보 서비스업', '약국 통합 플랫폼', '미래에셋증권', '16,400~20,200원', '16,400원', '292억원', '152.4:1', '19.3:1', '첫날 종가는 11,780원', '28.2% 낮았습니다', '매출 967억원', '순손실 97억원']) expect(t, x).toContain(x);
    expect(t).not.toMatch(/undefined|NaN|—|·|에요/);
  });
  it('a withdrawn or rejected company says how the review ended', () => {
    expect(companySummary(R({ reviewOutcome: 'withdrawn', preReview: { result: '심사 철회' }, dates: { preReviewFiled: '2025-05-29', reviewResult: '2025-09-01' } }), T)).toBe('바로팜은 2025년 5월 29일 코스닥 상장예비심사를 청구했으나 2025년 9월 1일 심사를 철회했습니다.');
    expect(companySummary(R({ reviewOutcome: 'rejected', dates: { preReviewFiled: '2025-05-29', reviewResult: '2025-09-01' } }), T)).toContain('미승인');
  });
  it('one under review, one approved and a SPAC merger', () => {
    expect(companySummary(R({ dates: { preReviewFiled: '2026-12-01' } }), T)).toContain('심사를 받고 있습니다');
    expect(companySummary(R({ reviewOutcome: 'approved', dates: { preReviewFiled: '2026-06-01', reviewResult: '2026-12-01' } }), T)).toContain('2026년 12월 1일 심사 승인을 받았습니다');
    expect(companySummary(R({ listingType: 'spac_merger', dates: { preReviewFiled: '2025-06-01', listing: '2026-03-02' } }), T)).toContain('스팩합병으로 상장');
  });
  it('when the price was adjusted later, tells only the ratio, since the two prices do not compare', () => {
    const t = companySummary(R({ listingType: 'spac', dates: { listing: '2022-02-21' }, offer: { underwriters: [], finalPrice: 2000 }, prices: { firstDayClose: 3098, adjOfferPrice: 2909 } }), T);
    expect(t).toContain('상장 첫날 종가는 공모가보다 6.5% 높았습니다'); expect(t).not.toContain('3,098');
  });
  it('does not say 상장 twice for relistings and transfers', () => {
    expect(companySummary(R({ listingType: 'relisting', dates: { listing: '2016-08-09' } }), T)).toContain('코스닥에 재상장한 회사'); expect(companySummary(R({ listingType: 'transfer', dates: { listing: '2016-08-09' } }), T)).toContain('코스닥에 이전상장한 회사');
  });
  it('names every special track', () => {
    for (const [k, w] of [['growth', '성장성 추천으로'], ['unprofitable', '이익미실현 특례로'], ['bizmodel', '사업모델 특례로']]) expect(companySummary(R({ track: k, dates: { listing: '2026-01-02' } }), T), k).toContain(`${w} 상장한`);
  });
  it('coming subscription days are told as a plan', () => {
    expect(companySummary(R({ reviewOutcome: 'approved', dates: { registrationFiled: '2026-12-01', subscriptionStart: '2027-01-21', subscriptionEnd: '2027-01-22' }, offer: { underwriters: [], priceBandLow: 5000, priceBandHigh: 6000 } }), T)).toContain('일반 청약은 2027년 1월 21일부터 22일까지입니다');
  });
  it('a page with almost nothing to say is thin', () => {
    expect(isThin(R({ dates: { preReviewFiled: '2017-01-01', reviewResult: '2017-03-01' }, reviewOutcome: 'withdrawn' }))).toBe(true); expect(isThin(full)).toBe(false);
    expect(isThin(R({ dates: { preReviewFiled: '2026-12-01' }, profile: { ceo: '김' }, financials: { industry: '업' } }))).toBe(false);
  });
});
