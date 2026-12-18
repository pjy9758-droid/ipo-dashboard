import { describe, it, expect } from 'vitest';
import { similarDeals, dealSummary, modelStats, brokerCompare, EMPTY_DEAL_FILTER } from '@/lib/pitch';
import { rec } from '../helpers/record';

const T = '2026-12-15';
const D = (id: string, listing: string, o: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, ...o, dates: { listing, ...o.dates }, offer: { underwriters: ['유진투자증권'], amountKrw: 300e8, finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, ...o.offer } });

describe('similarDeals', () => {
  const rs = [
    D('a', '2026-03-02', { financials: { industry: '의약품 제조업' } }),
    D('b', '2025-05-02', { market: 'KOSPI', offer: { amountKrw: 2000e8 } }),
    D('c', '2023-01-10', { profile: { mainProducts: '반도체 장비' } }),
    D('s', '2026-04-01', { listingType: 'spac' }),
    D('f', '2027-01-05'),
  ];
  it('keeps listed general deals from the start year, newest first', () => {
    expect(similarDeals(rs, { ...EMPTY_DEAL_FILTER, from: 2024 }, T).map(r => r.id)).toEqual(['a', 'b']);
  });
  it('filters by market, amount range in 억 and text in name, industry or products', () => {
    const f = { ...EMPTY_DEAL_FILTER, from: 2016 };
    expect(similarDeals(rs, { ...f, markets: ['KOSDAQ'] }, T).map(r => r.id)).toEqual(['a', 'c']);
    expect(similarDeals(rs, { ...f, minAmount: 1000 }, T).map(r => r.id)).toEqual(['b']);
    expect(similarDeals(rs, { ...f, maxAmount: 500 }, T).map(r => r.id)).toEqual(['a', 'c']);
    expect(similarDeals(rs, { ...f, q: '의약' }, T).map(r => r.id)).toEqual(['a']);
    expect(similarDeals(rs, { ...f, q: '반도체' }, T).map(r => r.id)).toEqual(['c']);
  });
});

describe('dealSummary', () => {
  it('counts deals and gives medians and averages', () => {
    const rs = [
      D('a', '2026-03-02', { offer: { valuation: { model: 'PER', perShare: 12_500 } }, results: { institutionalCompetition: 100 }, prices: { firstDayClose: 15_000, latest: 9_000 } }),
      D('b', '2026-04-02', { offer: { finalPrice: 8_000, valuation: { model: 'PER', perShare: 20_000 } }, results: { institutionalCompetition: 300 }, prices: { firstDayClose: 8_000, latest: 12_000 } }),
      D('c', '2026-05-02', { results: { institutionalCompetition: 500 } }),
    ];
    const s = dealSummary(rs);
    expect(s.count).toBe(3);
    expect(s.medianDiscount).toBeCloseTo(40);   // 실제 할인율 20%(10,000÷12,500), 60%(8,000÷20,000) → 40
    expect(s.medianComp).toBe(300);
    expect(s.avgFirstDay).toBeCloseTo(0.25);    // +50%, 0%
    expect(s.aboveBand).toBeCloseTo(2 / 3);     // 상단 2 / 3
    expect(s.belowOffer).toBe(1 / 2);           // 현재가 있는 2곳 중 1곳 하회
  });
  it('returns nulls when there is nothing to average', () => {
    expect(dealSummary([])).toEqual({ count: 0, medianDiscount: null, medianComp: null, avgFirstDay: null, aboveBand: null, belowOffer: null });
  });
});

describe('modelStats', () => {
  it('groups by valuation model with median multiple and discount, biggest group first', () => {
    const rs = [
      D('a', '2026-01-01', { offer: { valuation: { model: 'PER', multiple: 20, perShare: 12_500 } } }),
      D('b', '2026-01-02', { offer: { valuation: { model: 'PER', multiple: 30, perShare: 25_000, discount: [10, 20] } } }),   // 할인율 범위는 쓰지 않음
      D('c', '2026-01-03', { offer: { valuation: { model: 'EV/EBITDA', multiple: 12 } } }),
      D('d', '2026-01-04'),
      D('e', '2026-01-05', { offer: { valuation: { model: 'PER(주가수익비율)' } } }),   // 괄호 설명은 같은 모형으로
    ];
    expect(modelStats(rs)).toEqual([
      { model: 'PER', count: 3, medianMultiple: 25, medianDiscount: 40 },
      { model: 'EV/EBITDA', count: 1, medianMultiple: 12, medianDiscount: null },
    ]);
  });
});

describe('brokerCompare', () => {
  it('sums each broker’s lead deals, co-leads counted for every lead', () => {
    const rs = [
      D('a', '2026-01-01', { offer: { underwriters: ['유진투자증권'], amountKrw: 100e8 }, results: { institutionalCompetition: 100 } }),
      D('b', '2026-01-02', { offer: { underwriters: ['유진투자증권', 'NH투자증권'], amountKrw: 300e8 }, results: { institutionalCompetition: 500 } }),
      D('c', '2026-01-03', { offer: { underwriters: ['NH투자증권'], amountKrw: 200e8 } }),
    ];
    const [eu, nh, none] = brokerCompare(rs, ['유진', 'NH', '삼성']);
    expect(eu).toMatchObject({ broker: '유진', count: 2, amount: 400e8, medianComp: 300 });
    expect(nh).toMatchObject({ broker: 'NH', count: 2, amount: 500e8 });
    expect(none).toMatchObject({ broker: '삼성', count: 0, amount: 0, medianComp: null });
  });
});

describe('similarDeals with themes', () => {
  const T2 = '2026-12-15';
  const a = rec({ id: 'a', name: '가', dates: { listing: '2026-03-02' }, offer: { underwriters: ['NH투자증권'] } });
  const b = rec({ id: 'b', name: '나', dates: { listing: '2026-04-02' }, offer: { underwriters: ['NH투자증권'] } });
  const info = { a: { t: ['사이버 보안'], s: '당사는 모의해킹 서비스를 제공합니다.' }, b: { t: ['AI 비전·영상 분석', '생성형 AI·LLM'], s: '영상 분석 솔루션' } };
  it('keeps deals in any chosen theme', () => {
    expect(similarDeals([a, b], { ...EMPTY_DEAL_FILTER, from: 2024, themes: ['사이버 보안'] }, T2, info).map(r => r.id)).toEqual(['a']);
  });
  it('text search also looks at the business summary and theme names', () => {
    expect(similarDeals([a, b], { ...EMPTY_DEAL_FILTER, from: 2024, q: '모의해킹' }, T2, info).map(r => r.id)).toEqual(['a']);
    expect(similarDeals([a, b], { ...EMPTY_DEAL_FILTER, from: 2024, q: '영상' }, T2, info).map(r => r.id)).toEqual(['b']);
  });
});
