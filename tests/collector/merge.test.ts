import { describe, it, expect } from 'vitest';
import { mergeSources, joinRenamed } from '../../collector/merge';
import type { KindPreReview, KindOffering, DartOffering, KindPriceResult, DartDemandResult } from '../../collector/sources/types';
import type { ReviewOutcome } from '../../src/lib/types';

const pr = (name: string, filed: string, outcome?: ReviewOutcome, typeHint = '신규상장'): KindPreReview =>
  ({ name, market: 'KOSDAQ', preReviewFiled: filed, outcome, typeHint, underwriters: ['미래에셋증권'] });
const off = (name: string, filed: string, extra: Partial<KindOffering> = {}): KindOffering =>
  ({ name, registrationFiled: filed, underwriters: ['미래에셋증권'], ...extra });
const empty = { preReviews: [], offerings: [], dart: [], prices: [], results: [] };

describe('mergeSources', () => {
  it('keeps a re-filing after withdrawal as a separate record, offering joins the later filing', () => {
    const { records } = mergeSources({ ...empty,
      preReviews: [pr('에이비씨', '2024-03-01', 'withdrawn'), pr('에이비씨', '2025-06-01', 'approved')],
      offerings: [off('에이비씨', '2025-09-01')] });
    expect(records).toHaveLength(2);
    expect(records.find(r => r.dates.preReviewFiled === '2025-06-01')!.dates.registrationFiled).toBe('2025-09-01');
    expect(records.find(r => r.dates.preReviewFiled === '2024-03-01')!.dates.registrationFiled).toBeUndefined();
  });

  it('상장한 뒤 다른 공모의 수요예측 결과는 넣지 않는다 (삼양패키징)', () => {
    const res = (filed: string, o: object) => ({ corpCode: '1', name: '에이비씨', rceptNo: filed, filed, ...o }) as DartDemandResult;
    const r = mergeSources({ ...empty, offerings: [off('에이비씨', '2017-10-20', { listing: '2017-11-29' })], results: [res('2017-11-17', { institutionalCompetition: 16.73 }), res('2018-09-06', { institutionalCompetition: 5.48, lockupRatio: 0.1 })] }).records[0];
    expect(r.results.institutionalCompetition).toBe(16.73); expect(r.results.lockupRatio).toBeUndefined();
  });

  it('matches across name spellings', () => {
    const { records } = mergeSources({ ...empty,
      preReviews: [pr('㈜에이비씨', '2025-06-01', 'approved')],
      offerings: [off('주식회사 에이비씨', '2025-09-01', { finalPrice: 11500, listing: '2025-10-20' })] });
    expect(records).toHaveLength(1);
    expect(records[0].offer.finalPrice).toBe(11500);
    expect(records[0].dates.listing).toBe('2025-10-20');
  });

  it('does not attach an offering filed more than 2 years after the pre-review', () => {
    const { records } = mergeSources({ ...empty,
      preReviews: [pr('에이비씨', '2020-01-01', 'approved')], offerings: [off('에이비씨', '2023-01-02')] });
    expect(records).toHaveLength(2);
  });

  it('an offering without a pre-review in range becomes its own record', () => {
    const { records, unmatched } = mergeSources({ ...empty, offerings: [off('디이에프', '2016-02-01', { market: 'KOSPI' })] });
    expect(records).toHaveLength(1);
    expect(records[0].dates.registrationFiled).toBe('2016-02-01');
    expect(records[0].market).toBe('KOSPI');
    expect(unmatched).toEqual([]);
  });

  it('attaches DART details, demand results and first-day close', () => {
    const dart: DartOffering = { corpCode: '00566418', name: '엠디에스코리아', rceptNo: '20261120000001',
      registrationFiled: '2026-11-20', priceBandLow: 9500, priceBandHigh: 11500, shares: 2250000, underwriters: ['미래에셋증권'] };
    const result: DartDemandResult = { corpCode: '00566418', name: '엠디에스코리아', rceptNo: '20261211000512',
      filed: '2026-12-11', institutionalCompetition: 879.92, lockupRatio: 0.0109,
      bids: { above: 24, top: 1854, within: 6, bottom: 52, below: 10 } };
    const price: KindPriceResult = { name: '엠디에스코리아', listing: '2026-12-23', firstDayClose: 20000, month1: 15000, latest: 14000, latestDate: '2027-01-30' };
    const { records, unmatched } = mergeSources({ ...empty,
      preReviews: [pr('엠디에스코리아', '2026-07-01', 'approved')],
      offerings: [off('엠디에스코리아', '2026-11-20')], dart: [dart], results: [result], prices: [price] });
    const r = records[0];
    expect(r.id).toBe('00566418-20260701');
    expect(r.corpCode).toBe('00566418');
    expect(r.offer.priceBandHigh).toBe(11500);
    expect(r.offer.shares).toBe(2250000);
    expect(r.results.institutionalCompetition).toBe(879.92);
    expect(r.results.lockupRatio).toBe(0.0109);
    expect(r.results.bids).toEqual({ above: 24, top: 1854, within: 6, bottom: 52, below: 10 });
    expect(r.prices).toEqual({ firstDayClose: 20000, month1: 15000, latest: 14000, latestDate: '2027-01-30' });
    expect(r.links.dart).toBe('https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261120000001');
    expect(unmatched).toEqual([]);
  });
  it('carries DART schedule, syndicate, allotment and statements onto the record', () => {
    const dart: DartOffering = { corpCode: '1', name: '가나다', rceptNo: '20261120000001', registrationFiled: '2026-11-20', underwriters: ['미래'],
      shares: 1000, secondaryShares: 200, faceValue: 500, paymentDate: '2026-12-17', refundDate: '2026-12-17', allotmentNoticeDate: '2026-12-17',
      syndicate: [{ name: '미래', role: '대표', shares: 1000 }], depositRate: { institution: 0, retail: 50 },
      allotment: { retail: { pct: [25, 25], shares: [250, 250] } }, statements: [{ year: 2025, revenue: 10 }], track: 'tech',
      valuation: { model: 'PER', multiple: 20.5, perShare: 30000, discount: [20, 35] } };
    const r = mergeSources({ ...empty, preReviews: [pr('가나다', '2026-07-01', 'approved')], offerings: [off('가나다', '2026-11-20')], dart: [dart] }).records[0];
    expect(r.offer).toMatchObject({ faceValue: 500, secondaryShares: 200, syndicate: [{ name: '미래', role: '대표', shares: 1000 }],
      depositRate: { institution: 0, retail: 50 }, allotment: { retail: { pct: [25, 25], shares: [250, 250] } } });
    expect(r.dates).toMatchObject({ payment: '2026-12-17', refund: '2026-12-17', allotmentNotice: '2026-12-17' });
    expect(r.statements).toEqual([{ year: 2025, revenue: 10 }]);
    expect(r.track).toBe('tech');
    expect(r.offer.valuation).toEqual({ model: 'PER', multiple: 20.5, perShare: 30000, discount: [20, 35] });
  });

  it('drops a value per share the price band makes impossible (discount over 80%)', () => {
    const base = { corpCode: '1', name: '가나다', rceptNo: '20261120000001', registrationFiled: '2026-11-20', underwriters: ['미래'], priceBandLow: 24_000, priceBandHigh: 29_000 };
    const run = (perShare: number) => mergeSources({ ...empty, preReviews: [pr('가나다', '2026-07-01', 'approved')], offerings: [off('가나다', '2026-11-20')],
      dart: [{ ...base, valuation: { model: 'PER', multiple: 20, perShare, discount: [20, 35] } } as DartOffering] }).records[0].offer.valuation;
    expect(run(417_843)).toEqual({ model: 'PER', multiple: 20, discount: [20, 35] });         // 상단 29,000원이 평가액의 7%: 잘못 읽은 숫자
    expect(run(40_000)).toMatchObject({ perShare: 40_000 });                                    // 상단이 평가액의 72.5%: 그대로
  });

  it('the actual listing date from the price list replaces the planned one from the offering', () => {
    const { records } = mergeSources({ ...empty,
      offerings: [off('넥스트바이오메디컬', '2024-05-01', { listing: '2024-07-19' })],
      prices: [{ name: '넥스트바이오메디컬', listing: '2024-08-20', firstDayClose: 40000 }] });
    expect(records[0].dates.listing).toBe('2024-08-20');
  });

  it('a planned listing date after the last day the price list covers is kept (still scheduled)', () => {
    const { records } = mergeSources({ ...empty,
      offerings: [off('예정회사', '2024-05-01', { listing: '2024-07-10' })],
      prices: [{ name: '다른회사', listing: '2024-06-30' }] });
    expect(records.find(r => r.name === '예정회사')!.dates.listing).toBe('2024-07-10');
  });

  it('reports DART and price rows with no record as unmatched', () => {
    const { unmatched } = mergeSources({ ...empty,
      prices: [{ name: '없는회사', listing: '2026-01-05', firstDayClose: 1 }] });
    expect(unmatched).toEqual([{ source: 'kind-price', name: '없는회사', date: '2026-01-05' }]);
  });

  it('keeps KIND pre-review sponsors, result text and type text on the record', () => {
    const p = { ...pr('에이비씨', '2025-06-01', 'withdrawn'), resultRaw: '공모 철회', underwriters: ['유진투자증권(주)', '미래에셋증권 주식회사'] };
    const { records } = mergeSources({ ...empty, preReviews: [p], offerings: [off('에이비씨', '2025-09-01')] });
    expect(records[0].preReview).toEqual({ sponsors: ['유진투자증권(주)', '미래에셋증권 주식회사'], result: '공모 철회', type: '신규상장' });
  });

  it('classifies listing type from KIND hint', () => {
    const { records } = mergeSources({ ...empty, preReviews: [pr('에이비씨', '2025-06-01', undefined, '이전상장')] });
    expect(records[0].listingType).toBe('transfer');
  });

  it('record ids are unique for same-name filings', () => {
    const { records } = mergeSources({ ...empty,
      preReviews: [pr('에이비씨', '2024-03-01', 'withdrawn'), pr('에이비씨', '2025-06-01')] });
    expect(new Set(records.map(r => r.id)).size).toBe(2);
  });
  it('a withdrawn offering keeps no schedule (KIND list may still show its old dates)', () => {
    const dart: DartOffering = { corpCode: '1', name: '가나다', rceptNo: '20261120000001', registrationFiled: '2026-11-20', underwriters: [], withdrawn: true };
    const o = off('가나다', '2026-11-20', { subscriptionStart: '2026-12-10', subscriptionEnd: '2026-12-11', listing: '2026-12-16' } as Partial<KindOffering>);
    const r = mergeSources({ ...empty, preReviews: [pr('가나다', '2026-07-01', 'approved')], offerings: [o], dart: [dart] }).records[0];
    expect(r.offerWithdrawn).toBe(true);
    expect(r.dates.listing).toBeUndefined();
    expect(r.dates.subscriptionStart).toBeUndefined();
  });
});


describe('final price from DART', () => {
  it('fills the final price when KIND has none yet', () => {
    const dart: DartOffering = { corpCode: '1', name: '가나다', rceptNo: '20261120000001', registrationFiled: '2026-11-20', underwriters: [] };
    const res = { corpCode: '1', name: '가나다', rceptNo: '20261214000035', filed: '2026-11-21', finalPrice: 20000 };
    const r = mergeSources({ ...empty, preReviews: [pr('가나다', '2026-07-01', 'approved')], offerings: [off('가나다', '2026-11-20')], dart: [dart], results: [res] }).records[0];
    expect(r.offer.finalPrice).toBe(20000);
  });
});

describe('정정신고서로 일정이 바뀐 공모', () => {
  it('DART subscription dates that differ from KIND replace the KIND schedule and drop the old listing date', () => {
    const dart: DartOffering = { corpCode: '1', name: '가나다', rceptNo: '20261120000001', registrationFiled: '2026-11-20', underwriters: [],
      priceBandLow: 15000, priceBandHigh: 18000, subscriptionStart: '2027-01-26', subscriptionEnd: '2027-01-27',
      demandForecastStart: '2027-01-15', demandForecastEnd: '2027-01-21' };
    const kind = off('가나다', '2026-11-20', { demandForecastStart: '2026-12-08', demandForecastEnd: '2026-12-14',
      subscriptionStart: '2026-12-17', subscriptionEnd: '2026-12-18', listing: '2026-12-29' });
    const r = mergeSources({ ...empty, preReviews: [pr('가나다', '2026-07-01', 'approved')], offerings: [kind], dart: [dart] }).records[0];
    expect(r.dates).toMatchObject({ demandForecastStart: '2027-01-15', demandForecastEnd: '2027-01-21', subscriptionStart: '2027-01-26', subscriptionEnd: '2027-01-27' });
    expect(r.dates.listing).toBeUndefined();
    expect([r.offer.priceBandLow, r.offer.priceBandHigh]).toEqual([15000, 18000]);
  });
  it('same subscription dates keep KIND as is', () => {
    const dart: DartOffering = { corpCode: '1', name: '가나다', rceptNo: '20261120000001', registrationFiled: '2026-11-20', underwriters: [],
      subscriptionStart: '2026-12-17', subscriptionEnd: '2026-12-18' };
    const kind = off('가나다', '2026-11-20', { subscriptionStart: '2026-12-17', subscriptionEnd: '2026-12-18', listing: '2026-12-29' });
    const r = mergeSources({ ...empty, preReviews: [pr('가나다', '2026-07-01', 'approved')], offerings: [kind], dart: [dart] }).records[0];
    expect(r.dates.listing).toBe('2026-12-29');
  });
});

describe('일정 연기 표시', () => {
  it('keeps the earlier schedule on the record', () => {
    const postponed = { demandForecastStart: '2026-12-08', subscriptionStart: '2026-12-17', priceBandLow: 18000, priceBandHigh: 20000 };
    const dart: DartOffering = { corpCode: '1', name: '가나다', rceptNo: '20261120000001', registrationFiled: '2026-11-20', underwriters: [], postponed };
    const r = mergeSources({ ...empty, preReviews: [pr('가나다', '2026-07-01', 'approved')], offerings: [off('가나다', '2026-11-20')], dart: [dart] }).records[0];
    expect(r.postponed).toEqual(postponed);
  });
});

import { firstFilings } from '../../collector/sources/corp-fill';
describe('고유번호 보충 (DART 공모 목록에서 못 짝지은 옛 상장사)', () => {
  it('adds the corp code after the id is made, so the id stays the same', () => {
    const base = mergeSources({ ...empty, preReviews: [pr('옛회사', '2016-03-01', 'approved')] }).records[0];
    const { records } = mergeSources({ ...empty, preReviews: [pr('옛회사', '2016-03-01', 'approved')] }, { [base.id]: { corpCode: '00123456', rceptNo: '20160601000111' } });
    expect(records[0].id).toBe(base.id);
    expect(records[0].corpCode).toBe('00123456');
  });
  it('never replaces a corp code the record already has', () => {
    const { records } = mergeSources({ ...empty, preReviews: [pr('옛회사', '2016-03-01', 'approved')] });
    const r = { ...records[0], corpCode: '00999999' };
    expect(firstFilings([{ corpCode: '00999999', rceptNo: 'A' } as never], { [r.id]: { corpCode: '00123456', rceptNo: 'B' } }).get('00999999')).toBe('A');
  });
  it('firstFilings: DART offering list first, then the filled filings', () => {
    const m = firstFilings([{ corpCode: '1', rceptNo: 'a' } as never], { x: { corpCode: '2', rceptNo: 'b' }, y: { corpCode: '1', rceptNo: 'c' } });
    expect(m.get('1')).toBe('a');
    expect(m.get('2')).toBe('b');
  });
});

import { withCorpFill } from '../../collector/sources/corp-fill';
describe('withCorpFill', () => {
  it('gives saved records the filled corp code (keeping ids and existing codes)', () => {
    const rs = [{ id: 'a', corpCode: undefined }, { id: 'b', corpCode: '9' }] as never[];
    const out = withCorpFill(rs, { a: { corpCode: '1', rceptNo: 'x' }, b: { corpCode: '2', rceptNo: 'y' } }) as { id: string; corpCode?: string }[];
    expect(out.map(r => [r.id, r.corpCode])).toEqual([['a', '1'], ['b', '9']]);
  });
});

import { loadCorpFill } from '../../collector/sources/corp-fill';
describe('보충 목록은 수집 데이터 폴더 밖에 둔다', () => {
  it('reads the hand-matched list from collector/, where the data copy step cannot erase it', () => {
    const fill = loadCorpFill();
    expect(Object.keys(fill).length).toBe(127);
  });
});

import { makeRecordId, nameKey } from '../../collector/normalize';
describe('상호를 바꾼 회사는 한 기록으로', () => {
  const newId = makeRecordId(nameKey('씨메스로보틱스'), '2024-08-23');
  const input = { ...empty,
    preReviews: [pr('씨메스', '2024-04-01', 'approved')],
    offerings: [off('씨메스로보틱스', '2024-08-23', { finalPrice: 15000, listing: '2024-10-24' })],
    dart: [{ name: '씨메스', registrationFiled: '2024-04-02', corpCode: '01588189', rceptNo: '1', underwriters: [] } as unknown as DartOffering],
  };
  it('joins the pre-review and the offering filed under a new name when the DART company number is the same', () => {
    const { records, moves } = mergeSources(input, { [newId]: { corpCode: '01588189', rceptNo: '20240823000001' } });
    expect(records).toHaveLength(1);
    const r = records[0];
    expect(r.id).toBe('01588189-20240401');
    expect(r.name).toBe('씨메스로보틱스');          // 지금 이름
    expect(r.formerNames).toEqual(['씨메스']);       // 심사 청구 때 이름
    expect(r.dates).toMatchObject({ preReviewFiled: '2024-04-01', registrationFiled: '2024-08-23', listing: '2024-10-24' });
    expect(r.reviewOutcome).toBe('approved');
    expect(r.offer.finalPrice).toBe(15000);
    expect(moves).toEqual({ [newId]: '01588189-20240401' });
  });
  it('leaves different companies apart', () => {
    const { records, moves } = mergeSources(input, { [newId]: { corpCode: '09999999', rceptNo: '2' } });
    expect(records).toHaveLength(2);
    expect(moves).toEqual({});
  });
});

describe('다른 공모(상장 뒤 유상증자)의 DART 값은 쓰지 않는다', () => {
  const offering = { name: '가나다', market: 'KOSDAQ' as const, registrationFiled: '2018-04-26', subscriptionStart: '2018-05-29', subscriptionEnd: '2018-05-30', listing: '2018-06-08', underwriters: ['하나금융투자'] };
  const dart = (subscriptionStart: string) => [{ corpCode: '1', name: '가나다', rceptNo: '20180426000347', registrationFiled: '2018-04-26', underwriters: ['한양증권'], priceBandLow: 6220, shares: 5600000, faceValue: 500, syndicate: [{ name: '한양증권', role: '대표' }], subscriptionStart, subscriptionEnd: subscriptionStart, paymentDate: '2022-09-16' }];
  const none = { preReviews: [], results: [], prices: [] };
  it('years later: KIND dates stay, and nothing from the other filing is shown', () => {
    const [r] = mergeSources({ ...none, offerings: [offering], dart: dart('2022-09-05') }).records;
    expect(r.dates).toMatchObject({ subscriptionStart: '2018-05-29', listing: '2018-06-08' }); expect(r.dates.payment).toBeUndefined();
    expect(r.offer.syndicate).toBeUndefined(); expect(r.offer.priceBandLow).toBeUndefined(); expect(r.offer.underwriters).toEqual(['하나금융투자']); expect(r.corpCode).toBe('1');
  });
  it('within a year but after the real listing: same', () => {
    const [r] = mergeSources({ ...none, offerings: [offering], prices: [{ name: '가나다', listing: '2018-06-08' }], dart: dart('2018-11-05') }).records;
    expect(r.dates).toMatchObject({ subscriptionStart: '2018-05-29', listing: '2018-06-08' }); expect(r.offer.syndicate).toBeUndefined();
  });
  it('a renamed company keeps the real listing day and the corrected subscription days', () => {
    const [r] = mergeSources({ preReviews: [{ name: '옛이름', market: 'KOSDAQ', preReviewFiled: '2024-06-26', reviewResult: '2024-11-13', outcome: 'approved', underwriters: [] } as never], results: [],
      offerings: [{ ...offering, name: '새이름', registrationFiled: '2024-12-13', subscriptionStart: '2025-01-17', subscriptionEnd: '2025-01-20', listing: '2025-02-03' }],
      dart: [{ corpCode: '1', name: '옛이름', rceptNo: '1', registrationFiled: '2024-12-13', underwriters: [], subscriptionStart: '2025-02-13', subscriptionEnd: '2025-02-14' }],
      prices: [{ name: '옛이름', listing: '2025-02-24', firstDayClose: 34000 }] }, { 'x': { corpCode: '1' } } as never).records;
    expect(r.name).toBe('옛이름');
    const j = joinRenamed([{ ...r }, { ...r, id: 'n', name: '새이름', dates: { registrationFiled: '2024-12-13', subscriptionStart: '2025-01-17', listing: '2025-02-03' }, prices: {}, corpCode: '1' } as never]).kept[0];
    expect(j.dates).toMatchObject({ subscriptionStart: '2025-02-13', listing: '2025-02-24', registrationFiled: '2024-12-13' });
  });
});

describe('KIND 공모기업 목록에 없는 신고서', () => {
  const input = (x: object = {}) => ({ preReviews: [{ name: '제이앤티지', market: 'KOSDAQ', preReviewFiled: '2026-06-11', reviewResult: '2026-10-12', outcome: 'approved', underwriters: ['대신증권(주)'] }], offerings: [], prices: [], results: [],
    dart: [{ corpCode: '01403198', name: '제이앤티지', rceptNo: '20261215000498', registrationFiled: '2026-12-15', underwriters: ['대신증권(주)'], shares: 1_000_000, priceBandLow: 21000, priceBandHigh: 26000, demandForecastStart: '2027-01-04', demandForecastEnd: '2027-01-08', subscriptionStart: '2027-01-13', subscriptionEnd: '2027-01-14', ...x }] }) as never;
  it('the filing date and demand forecast come from the filing itself', () => {
    const d = mergeSources(input()).records[0].dates;
    expect(d).toMatchObject({ registrationFiled: '2026-12-15', demandForecastStart: '2027-01-04', demandForecastEnd: '2027-01-08', subscriptionStart: '2027-01-13' });
  });
  it('a withdrawn filing leaves the company waiting, without a filing date', () => { expect(mergeSources(input({ withdrawn: true })).records[0].dates.registrationFiled).toBeUndefined(); });
});

describe('표기만 다른 스팩은 하나로 (사용자가 찾은 오류, 2026-12-28)', () => {
  it('케이비제34호스팩의 심사와 KB제34호스팩의 상장이 한 기록이 된다', () => {
    const { records, moves } = mergeSources({ ...empty, preReviews: [pr('케이비제34호스팩', '2026-06-12', 'approved'), pr('케이비제35호스팩', '2026-06-20', 'approved')], offerings: [off('KB제34호스팩', '2026-08-13', { listing: '2026-09-22' })] });
    expect(records.map(r => r.name)).toEqual(['KB제34호스팩', '케이비제35호스팩']); expect(records[0].dates).toMatchObject({ preReviewFiled: '2026-06-12', listing: '2026-09-22' }); expect(records[0].formerNames).toBeUndefined(); expect(Object.values(moves)).toEqual([records[0].id]);
  });
  it('회사나 번호가 다르면 합치지 않는다', () => { for (const [a, b] of [['한국제4호스팩', '한국14호스팩'], ['신한제5호스팩', '신영5호스팩'], ['케이비전자', 'KB전자']]) expect(mergeSources({ ...empty, preReviews: [pr(a, '2026-06-12', 'approved')], offerings: [off(b, '2026-08-13')] }).records).toHaveLength(2); });
});

describe('이름을 바꾼 회사가 두 번 나오던 것 (2026-12-29: 아이엔지생명과 오렌지라이프, 엘비루셈과 LB루셈, 바이옵트로와 NPX)', () => {
  const dates = { registrationFiled: '2017-03-23', subscriptionStart: '2017-04-27', subscriptionEnd: '2017-04-28', listing: '2017-05-11' };
  const old = () => ({ id: '00176792-20170209', name: '아이엔지생명', market: 'KOSPI', listingType: 'general', corpCode: '00176792', dates: { ...dates, preReviewFiled: '2017-02-09' }, offer: { underwriters: ['삼성증권(주)'], shares: 33500000 }, results: { institutionalCompetition: 3.97 }, prices: { firstDayClose: 31600 } }) as never;
  const now = (o: object = {}) => ({ id: 'n1', name: '오렌지라이프', market: 'KOSPI', listingType: 'general', dates, offer: { underwriters: ['삼성증권(주)'], finalPrice: 33000 }, results: {}, prices: {}, ...o }) as never;
  it('고유번호가 없어도 신고서 제출일, 청약일, 상장일, 주관사가 모두 같으면 한 회사다', () => {
    const { kept, moves } = joinRenamed([old(), now()]); expect(kept).toHaveLength(1); expect(moves).toEqual({ n1: '00176792-20170209' });
    expect(kept[0]).toMatchObject({ name: '오렌지라이프', formerNames: ['아이엔지생명'], offer: { finalPrice: 33000, shares: 33500000 }, results: { institutionalCompetition: 3.97 }, prices: { firstDayClose: 31600 } });
  });
  it('하나라도 다르면 다른 회사로 둔다', () => {
    for (const o of [{ dates: { ...dates, listing: '2017-05-12' } }, { dates: { ...dates, registrationFiled: '2017-03-24' } }, { offer: { underwriters: ['다른증권'], finalPrice: 33000 } }, { corpCode: '99999999' }, { market: 'KOSDAQ' }]) expect(joinRenamed([old(), now(o)]).kept).toHaveLength(2);
  });
});

describe('옛 이름 심사 기록과 새 이름 공모 기록이 따로 남던 것 (2026-12-30: 티슈진, 피비파마, 미투젠)', () => {
  const uw = ['삼성증권(주)'];
  const old = (o: object = {}) => ({ id: 'na47d3b81-20200528', name: '피비파마', market: 'KOSPI', listingType: 'general', dates: { preReviewFiled: '2020-05-28', reviewResult: '2020-11-03', listing: '2021-02-05' }, offer: { underwriters: uw, finalPrice: 32000 }, results: {}, prices: { firstDayClose: 32800 }, links: { kind: 'k' }, reviewOutcome: 'approved', ...o }) as never;
  const now = (o: object = {}) => ({ id: '01510489-20201111', name: '프레스티지바이오파마', market: 'KOSPI', listingType: 'general', corpCode: '01510489', dates: { registrationFiled: '2020-11-11', subscriptionStart: '2021-01-25', listing: '2021-02-05' }, offer: { underwriters: uw, finalPrice: 32000, amountKrw: 490932000000 }, results: { institutionalCompetition: 819.76 }, prices: {}, links: { dart: 'd' }, ...o }) as never;
  it('상장일, 시장, 확정공모가, 주관사가 같으면 한 회사로 합치고 심사와 공모 값을 모두 남긴다', () => {
    const { kept, moves } = joinRenamed([old(), now()]); expect(kept).toHaveLength(1); expect(moves).toEqual({ '01510489-20201111': 'na47d3b81-20200528' });
    expect(kept[0]).toMatchObject({ name: '프레스티지바이오파마', formerNames: ['피비파마'], corpCode: '01510489', dates: { reviewResult: '2020-11-03', subscriptionStart: '2021-01-25' }, offer: { amountKrw: 490932000000 }, prices: { firstDayClose: 32800 }, links: { kind: 'k', dart: 'd' } });
  });
  it('하나라도 다르거나, 이미 자기 공모가 있거나 고유번호가 있으면 두 회사다', () => {
    for (const o of [{ offer: { underwriters: uw, finalPrice: 31000 } }, { offer: { underwriters: ['다른증권'], finalPrice: 32000 } }, { market: 'KOSDAQ' }, { corpCode: '00000001' }, { dates: { preReviewFiled: '2020-05-28', listing: '2021-02-08' } }, { dates: { preReviewFiled: '2020-05-28', subscriptionStart: '2021-01-20', listing: '2021-02-05' } }]) expect(joinRenamed([old(o), now()]).kept).toHaveLength(2);
  });
  it('스팩은 표기만 다른 같은 번호일 때만 합친다 (IBKS19호스팩과 IBKS제19호스팩)', () => {
    const d = { registrationFiled: '2022-07-04', subscriptionStart: '2022-08-16', listing: '2022-08-26' }, sp = (id: string, name: string, dates: object, o: object = {}) => ({ id, name, market: 'KOSDAQ', listingType: 'spac', dates, offer: { underwriters: ['IBK투자증권(주)'], finalPrice: 2000 }, results: {}, prices: {}, links: {}, ...o }) as never;
    const a = sp('01632851-20220422', 'IBKS19호스팩', { ...d, preReviewFiled: '2022-04-22' }, { corpCode: '01632851' });
    expect(joinRenamed([a, sp('n93', 'IBKS제19호스팩', d)]).kept).toHaveLength(1); expect(joinRenamed([a, sp('n94', 'IBKS제20호스팩', d)]).kept).toHaveLength(2);
  });
  it('저장된 원자료를 다시 합쳐도 같은 회사가 두 번 나오지 않는다', async () => {
    const { readFileSync } = await import('node:fs'), { loadCorpFill } = await import('../../collector/sources/corp-fill'), { loadBandFill } = await import('../../collector/sources/band-fill');
    const { records } = mergeSources(JSON.parse(readFileSync('data/raw.json', 'utf-8')), loadCorpFill(), loadBandFill()), names = new Set(records.map(r => r.name));
    for (const n of ['피비파마', '티슈진', '미투젠', '아이엔지생명', '엘비루셈', '바이옵트로', 'IBKS19호스팩']) expect(names.has(n), n).toBe(false);
    for (const n of ['프레스티지바이오파마', '코오롱티슈진', '고스트스튜디오', '오렌지라이프', 'LB루셈', 'NPX', 'IBKS제19호스팩']) expect(records.filter(r => r.name === n), n).toHaveLength(1);
  }, 30_000);
});

describe('신고서의 이름이 거래소 이름과 다른 회사', () => {
  const o = { name: '새이름', market: 'KOSDAQ', registrationFiled: '2016-01-18', subscriptionStart: '2016-02-23', subscriptionEnd: '2016-02-24', listing: '2016-03-04', underwriters: [] } as unknown as KindOffering;
  const d = (x: object) => ({ corpCode: '00874803', name: '옛이름통신', rceptNo: '20160118000190', registrationFiled: '2016-01-18', underwriters: [], statements: [{ year: 2014, revenue: 5 }], ...x }) as unknown as DartOffering;
  const id = mergeSources({ ...empty, offerings: [o] }).records[0].id, run = (x: object) => mergeSources({ ...empty, offerings: [o], dart: [d(x)] }, { [id]: { corpCode: '00874803' } } as never).records[0];
  it('고유번호로 이어 재무를 붙인다 (AP위성통신 → AP위성)', () => expect(run({}).statements).toEqual([{ year: 2014, revenue: 5 }]));
  it('다른 때의 공모에는 붙이지 않는다', () => expect(run({ registrationFiled: '2019-01-18' }).statements).toBeUndefined());
});
