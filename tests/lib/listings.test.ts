import { describe, it, expect } from 'vitest';
import { DEFAULT_COLUMNS, listedRows, COLUMNS, sortRows, averages, monthlyListings } from '@/lib/listings';
import type { IpoRecord } from '@/lib/types';
import { rec } from '../helpers/record';

const L = (id: string, listing: string, extra: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000, priceBandLow: 9000, priceBandHigh: 10000, underwriters: ['유진투자증권(주)'] }, ...extra });
const recs = [
  L('가', '2026-03-02', { prices: { firstDayClose: 20000, latest: 15000 }, results: { institutionalCompetition: 900 } }),
  L('나', '2026-07-10', { market: 'KOSPI', prices: { firstDayClose: 9000 }, offer: { finalPrice: 10000, underwriters: ['미래에셋증권'] } }),
  L('다', '2025-05-01'),
  L('스팩', '2026-04-01', { listingType: 'spac' }),
  L('예정', '2026-12-30'),
];
const T = '2026-12-15';

describe('listedRows', () => {
  it('listings of the year up to today, filtered by market, type, broker and search', () => {
    expect(listedRows(recs, { year: 2026, markets: [], types: [], broker: '', q: '' }, T).map(r => r.id)).toEqual(['나', '스팩', '가']);
    expect(listedRows(recs, { year: 2026, markets: ['KOSPI'], types: [], broker: '', q: '' }, T).map(r => r.id)).toEqual(['나']);
    expect(listedRows(recs, { year: 2026, markets: [], types: ['general'], broker: '유진', q: '' }, T).map(r => r.id)).toEqual(['가']);
    expect(listedRows(recs, { year: null, markets: [], types: [], broker: '', q: '다' }, T).map(r => r.id)).toEqual(['다']);
  });
});

describe('columns', () => {
  const col = (k: string) => COLUMNS.find(c => c.key === k)!;
  it('first-day and current return vs offer price', () => {
    expect(col('firstDay').value(recs[0])).toBeCloseTo(1);
    expect(col('current').value(recs[0])).toBeCloseTo(0.5);
    expect(col('firstDay').format(recs[1])).toBe('-10.0%');
    expect(col('band').format(recs[0])).toBe('상단');
  });
  it('sort by a column, blanks last either way', () => {
    const rows = [recs[0], recs[2], recs[1]];
    expect(sortRows(rows, 'firstDay', 'desc').map(r => r.id)).toEqual(['가', '나', '다']);
    expect(sortRows(rows, 'firstDay', 'asc').map(r => r.id)).toEqual(['나', '가', '다']);
  });
  it('averages of numeric columns over rows that have a value', () => {
    const a = averages([recs[0], recs[1]], ['firstDay', 'institutional']);
    expect(a.firstDay).toBeCloseTo(0.45);
    expect(a.institutional).toBe(900);
  });
});

describe('co-lead managers (공동대표·공동주관)', () => {
  const co = rec({ id: '공동', name: '공동', dates: { listing: '2026-05-01' },
    offer: { underwriters: ['미래에셋증권 주식회사', '삼성증권(주)'] } });
  const syn = rec({ id: '인수단', name: '인수단', dates: { listing: '2026-05-02' },
    offer: { underwriters: ['한국투자증권(주)'], syndicate: [{ name: '한국투자증권', role: '대표' }, { name: '유진투자증권', role: '공동' }, { name: '키움증권', role: '인수' }] } });
  it('column lists every lead and co-lead, not the 인수단', () => {
    const c = COLUMNS.find(x => x.key === 'broker')!;
    expect(c.label).toBe('주관사');
    expect(c.format(co)).toBe('미래, 삼성');
    expect(c.format(syn)).toBe('한투, 유진');
  });
  it('broker filter matches a co-lead too', () => {
    const f = { year: 2026, markets: [], types: [], q: '' };
    expect(listedRows([co, syn], { ...f, broker: '삼성' }, T).map(r => r.id)).toEqual(['공동']);
    expect(listedRows([co, syn], { ...f, broker: '유진' }, T).map(r => r.id)).toEqual(['인수단']);
    expect(listedRows([co, syn], { ...f, broker: '키움' }, T)).toEqual([]);
  });
});

describe('default columns', () => {
  it('retail competition sits right after institutional', () => {
    const i = DEFAULT_COLUMNS.indexOf('institutional');
    expect(DEFAULT_COLUMNS[i + 1]).toBe('retail');
  });
});

describe('track column', () => {
  it('트랙 column follows 시장 by default', () => {
    expect(DEFAULT_COLUMNS[DEFAULT_COLUMNS.indexOf('market') + 1]).toBe('track');
    expect(COLUMNS.find(c => c.key === 'track')!.label).toBe('트랙');
  });
});

describe('adjusted offer price in listings', () => {
  it('첫날 수익률 column uses KIND (수정) 공모가', () => {
    const r = rec({ id: 'tw', name: '티웨이', dates: { listing: '2018-08-01' }, offer: { finalPrice: 12_000, underwriters: [] }, prices: { adjOfferPrice: 30_782, firstDayClose: 29_757 } });
    const col = COLUMNS.find(c => c.key === 'firstDay')!;
    expect(col.value(r)).toBeCloseTo(29_757 / 30_782 - 1);
  });
});

describe('monthlyListings', () => {
  it('counts listings and sums offering amount per month, all 12 months', () => {
    const rs = [
      { dates: { listing: '2026-01-10' }, offer: { amountKrw: 1e10 } },
      { dates: { listing: '2026-01-20' }, offer: { amountKrw: 2e10 } },
      { dates: { listing: '2026-03-05' }, offer: {} },
    ] as unknown as IpoRecord[];
    const m = monthlyListings(rs);
    expect(m).toHaveLength(12);
    expect(m[0]).toMatchObject({ month: 1, count: 2, amount: 3e10 });
    expect(m[1]).toMatchObject({ month: 2, count: 0, amount: 0 });
    expect(m[2]).toMatchObject({ month: 3, count: 1, amount: 0 });
  });
});

describe('밸류에이션 항목', () => {
  it('is a default column right after 밴드 위치, showing method, multiple and the filing discount range before pricing', () => {
    expect(DEFAULT_COLUMNS[DEFAULT_COLUMNS.indexOf('band') + 1]).toBe('valuation');
    const c = COLUMNS.find(x => x.key === 'valuation')!;
    expect(c.label).toBe('밸류에이션');
    expect(c.format(rec({ offer: { underwriters: [], valuation: { model: 'PER', multiple: 21.04, discount: [20, 30] } } }))).toBe('PER 21.0배\n할인 20.0~30.0%');
  });
  it('puts the applied discount on a second line so the table stays narrow', () => {
    const c = COLUMNS.find(x => x.key === 'valuation')!;
    expect(c.format(rec({ offer: { underwriters: [], finalPrice: 8_000, valuation: { model: 'PER', multiple: 21.04, perShare: 10_000 } } }))).toBe('PER 21.0배\n할인 20.0%');
  });
});

import { reviewRows } from '@/lib/listings';

describe('reviewRows (미승인·철회 보기)', () => {
  const T = '2026-12-15';
  const rs = [
    rec({ id: 'n1', name: '미승인사', reviewOutcome: 'rejected', dates: { preReviewFiled: '2026-03-01', reviewResult: '2026-08-30' }, offer: { underwriters: ['유진투자증권(주)'] } }),
    rec({ id: 'w1', name: '심사철회사', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2025-11-01', reviewResult: '2026-02-01' } }),
    rec({ id: 'o1', name: '공모철회사', reviewOutcome: 'approved', offerWithdrawn: true, offer: { priceBandLow: 15000, priceBandHigh: 18000 },
      dates: { preReviewFiled: '2025-08-01', reviewResult: '2025-12-01', registrationFiled: '2026-05-10' } }),
    rec({ id: 'old', name: '작년철회', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2025-01-01', reviewResult: '2025-04-01' } }),
    rec({ id: 'ok', name: '승인사', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-01-01', reviewResult: '2026-04-01' } }),
    rec({ id: 'sp', name: '스팩철회', listingType: 'spac', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2026-01-01', reviewResult: '2026-03-01' } }),
  ];
  const f = { year: 2026, markets: [], types: [], broker: '', q: '' };
  it('lists rejections, review withdrawals and offer withdrawals of the year, newest first', () => {
    expect(reviewRows(rs, f, T).map(x => [x.r.id, x.kind, x.date])).toEqual([
      ['n1', 'rejected', '2026-08-30'], ['o1', 'offerWithdrawn', '2026-05-10'], ['sp', 'withdrawn', '2026-03-01'], ['w1', 'withdrawn', '2026-02-01']]);
  });
  it('review days from filing to result; filters as on the listing view', () => {
    const rows = reviewRows(rs, { ...f, types: ['general'], broker: '유진' }, T);
    expect(rows.map(x => x.r.id)).toEqual(['n1']);
    expect(rows[0].days).toBe(182);
    expect(reviewRows(rs, { ...f, year: null }, T)).toHaveLength(5);
  });
});

describe('monthlyListings band mix', () => {
  it('counts each month\'s listings by where the final price landed in the band', () => {
    const R = (d: string, p: number | undefined) => ({ dates: { listing: d }, offer: { finalPrice: p, priceBandLow: 8_000, priceBandHigh: 10_000 } });
    const m = monthlyListings([R('2026-05-01', 12_000), R('2026-05-02', 10_000), R('2026-05-03', 8_000), R('2026-05-04', undefined)] as unknown as IpoRecord[]);
    expect(m[4].band).toEqual({ above: 1, top: 1, within: 0, bottom: 1, below: 0 });
    expect(m[4].count).toBe(4);
  });
});

