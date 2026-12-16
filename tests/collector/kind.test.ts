import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseKindPreReviews, parseKindOfferings, parseKindPrices } from '../../collector/sources/kind';

const fx = (f: string) => readFileSync(`tests/fixtures/kind/${f}`, 'utf-8');
/** 행을 모두 지우고 건수를 0으로 바꾼 '결과 없음' 화면 (실제 빈 응답은 아직 받지 못해 fixture에서 만든다) */
const emptied = (html: string) =>
  html.replace(/<tbody>[\s\S]*<\/tbody>/, '<tbody><tr><td colspan="9">조회된 결과값이 없습니다.</td></tr></tbody>')
      .replace(/전체 <em>\d+<\/em>건/, '전체 <em>0</em>건');

describe('parseKindPreReviews', () => {
  const rows = parseKindPreReviews(fx('listinvstg-2026H2.html'));
  it('reads every row', () => expect(rows).toHaveLength(83));
  it('first row fields', () => expect(rows[0]).toEqual({
    name: '피알지에스앤텍', market: 'KOSDAQ', preReviewFiled: '2026-12-11', reviewResult: undefined,
    outcome: undefined, resultRaw: '청구서 접수', typeHint: '신규상장', underwriters: ['신한투자증권 주식회사', '유안타증권(주)'],
    kindUrl: 'https://kind.krx.co.kr/listinvstg/listinvstgcom.do?method=searchListInvstgCorpDetail&bizProcNo=20260326000236',
  }));
  it('2016 rows include KOSPI and spac mergers', () => {
    const old = parseKindPreReviews(fx('listinvstg-2016H1.html'));
    expect(old).toHaveLength(64);
    expect(old.filter(r => r.market === 'KOSPI')).toHaveLength(17);
    expect(old.filter(r => r.typeHint === '스팩 존속합병')).toHaveLength(10);
  });
  it('maps outcomes', () => {
    const old = parseKindPreReviews(fx('listinvstg-2016H1.html'));
    expect(old.filter(r => r.outcome === 'approved')).toHaveLength(52);
    expect(old.filter(r => r.outcome === 'rejected')).toHaveLength(3);
    expect(old.filter(r => r.outcome === 'withdrawn')).toHaveLength(9);
    expect(old.every(r => r.reviewResult)).toBe(true);
  });
  it('empty result → []', () => expect(parseKindPreReviews(emptied(fx('listinvstg-2026H2.html')))).toEqual([]));
  it('missing column → layout changed', () =>
    expect(() => parseKindPreReviews(fx('listinvstg-2026H2.html').replace('심사결과, ', ''))).toThrow('KIND layout changed'));
  it('more rows than the total → layout changed', () =>
    expect(() => parseKindPreReviews(fx('listinvstg-2026H2.html').replace('전체 <em>83</em>건', '전체 <em>82</em>건'))).toThrow('KIND layout changed'));
  it('missing total → layout changed', () =>
    expect(() => parseKindPreReviews(fx('listinvstg-2026H2.html').replace(/전체 <em>83<\/em>건/, ''))).toThrow('KIND layout changed'));
});

describe('parseKindOfferings', () => {
  const rows = parseKindOfferings(fx('pubofrprog-2026H2.html'));
  it('reads every row', () => expect(rows).toHaveLength(51));
  it('row without final price yet', () => expect(rows[1]).toEqual({
    name: '엠디에스코리아', market: 'KOSDAQ', registrationFiled: '2026-11-17',
    demandForecastStart: '2026-12-03', demandForecastEnd: '2026-12-09',
    subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15',
    finalPrice: undefined, amountKrw: undefined, listing: '2026-12-23', underwriters: ['미래에셋증권 주식회사'],
  }));
  it('row with final price and amount (백만원 → 원)', () => {
    const r = rows.find(x => x.name === '신영스팩12호')!;
    expect(r.finalPrice).toBe(2000);
    expect(r.amountKrw).toBe(12_500_000_000);
  });
  it('empty result → []', () => expect(parseKindOfferings(emptied(fx('pubofrprog-2026H2.html')))).toEqual([]));
  it('missing column → layout changed', () =>
    expect(() => parseKindOfferings(fx('pubofrprog-2026H2.html').replace('청약일정, ', ''))).toThrow('KIND layout changed'));
});

describe('parseKindPrices', () => {
  const rows = parseKindPrices(fx('pubprc-2026.html'));
  it('reads every row', () => expect(rows).toHaveLength(72));
  it('first-day close', () =>
    expect(rows.find(r => r.name === '엔키화이트햇')).toEqual({ name: '엔키화이트햇', listing: '2026-12-11', firstDayClose: 56000, stockCode: '0091L0',
      latest: 56000, latestDate: '2026-12-11' }));
  it('1개월 price and latest price; 0 means not yet', () =>
    expect(rows.find(r => r.name === '이에스티')).toMatchObject({ name: '이에스티', listing: '2026-11-04', firstDayClose: 9890,
      month1: 3870, latest: 3480, latestDate: '2026-12-11' }));
  it('(수정) 공모가 is kept only when it differs from 공모가 (split or merger after listing)', () => {
    const html = fx('pubprc-2026.html').replace(/(엔키화이트햇[\s\S]*?16,500[\s\S]*?)16,500/, '$18,250');
    expect(parseKindPrices(html).find(r => r.name === '엔키화이트햇')!.adjOfferPrice).toBe(8250);
    expect(rows.find(r => r.name === '이에스티')!.adjOfferPrice).toBeUndefined();
  });
  it('empty result → []', () => expect(parseKindPrices(emptied(fx('pubprc-2026.html')))).toEqual([]));
  it('missing header → layout changed', () =>
    expect(() => parseKindPrices(fx('pubprc-2026.html').replace(/<th class="thc" scope="col">종가<\/th>/, ''))).toThrow('KIND layout changed'));
});

import { parseKindPreReviewDetail } from '../../collector/sources/kind';
describe('parseKindPreReviewDetail', () => {
  it('reads the latest financials (백만원) and industry', () =>
    expect(parseKindPreReviewDetail(fx('listinvstg-detail.html'))).toMatchObject({
      industry: '자연과학 및 공학 연구개발업', revenue: 0, pretaxIncome: -33760, netIncome: -33760, equity: -61757 }));
  it('reads the company profile', () =>
    expect(parseKindPreReviewDetail(fx('listinvstg-detail.html'))).toMatchObject({
      ceo: '박범준', companyType: '벤처', founded: '2017-09-29', employees: 36,
      address: '부산광역시 금정구 금정로 252 9층 (구서동, 세정타워)', mainProducts: 'Neo-PPI 개념 기반 희귀유전질환 저분자화합물 치료제 개발',
      largestHolder: '박범준', largestHolderPct: 29, faceValue: 500, auditor: '대주회계법인',
      listingShares: 12221188, offerShares: 1800000 }));
  it('blank fields are left out', () => {
    const d = parseKindPreReviewDetail(fx('listinvstg-detail.html'));
    expect('homepage' in d).toBe(false);
    expect('phone' in d).toBe(false);
  });
  it('a page without the table → layout changed', () =>
    expect(() => parseKindPreReviewDetail('<html><body>점검중</body></html>')).toThrow('KIND layout changed'));
});

describe('parseKindPrices stock code', () => {
  it('reads the stock code from the KIND issuer code in each row', () => {
    const r = parseKindPrices(readFileSync('tests/fixtures/kind/pubprc-2026.html', 'utf-8'));
    expect(r.find(x => x.name === '엔키화이트햇')?.stockCode).toBe('0091L0');
  });
});
