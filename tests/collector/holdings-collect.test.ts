import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { collectHoldings, type HoldingsCache } from '../../collector/holdings';
import type { IpoRecord } from '../../src/lib/types';

const fx = (f: string) => readFileSync(`tests/fixtures/dart/${f}`, 'utf-8');
const rec = (over: Partial<IpoRecord>): IpoRecord => ({ id: 'id', name: '유캐스트', market: 'KOSDAQ', listingType: 'general', corpCode: '001',
  dates: { registrationFiled: '2026-10-20', listing: '2026-11-30' }, offer: { underwriters: ['유진투자증권(주)'], finalPrice: 19_000 },
  results: {}, prices: {}, links: {}, ...over });
const raw = {
  dart: [{ corpCode: '001', name: '유캐스트', rceptNo: '20261020000001', registrationFiled: '2026-10-20', underwriters: [], bandRceptNo: '20261117000109' }],
  results: [{ corpCode: '001', name: '유캐스트', rceptNo: '20261117000109', filed: '2026-11-17' },
    { corpCode: '001', name: '유캐스트', rceptNo: '20261123000249', filed: '2026-11-23' }],
};
const docs: Record<string, string> = { '20261117000109': fx('final-ucast-20261117000109.xml'), '20261123000249': fx('issuance-ucast-20261123000249.xml') };

describe('collectHoldings', () => {
  it('reads the final terms and the issuance report of a recent offering, tagging rows with the broker', async () => {
    const asked: string[] = [];
    const rows = await collectHoldings([rec({})], raw, '2026-12-15', async n => { asked.push(n); return docs[n]; }, {});
    expect(asked).toEqual(['20261117000109', '20261123000249']);
    expect(rows.map(r => `${r.broker} ${r.kind}`)).toEqual(['유진 investment', '유진 warrant', '유진·신영 unsubscribed']);
    expect(rows[0].source).toBe('https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261117000109');
  });
  it('covers offerings led by any broker', async () => {
    const asked: string[] = [];
    await collectHoldings([rec({ offer: { underwriters: ['삼성증권'], finalPrice: 19_000 } })], raw, '2026-12-15', async n => { asked.push(n); return docs[n]; }, {});
    expect(asked).toEqual(['20261117000109', '20261123000249']);
  });
  it('skips offerings listed more than two years ago and SPACs', async () => {
    const asked: string[] = [];
    await collectHoldings([rec({ dates: { registrationFiled: '2026-10-20', listing: '2024-11-01' } }), rec({ listingType: 'spac' })],
      raw, '2026-12-15', async n => { asked.push(n); return docs[n]; }, {});
    expect(asked).toEqual([]);
  });
  it('documents already read are taken from the cache; only a new issuance report is fetched', async () => {
    const cache: HoldingsCache = {};
    await collectHoldings([rec({})], raw, '2026-12-15', async n => docs[n], cache);
    expect(Object.keys(cache)).toEqual(['20261117000109']);
    const asked: string[] = [];
    const rows = await collectHoldings([rec({})], raw, '2026-12-15', async n => { asked.push(n); return docs[n]; }, cache);
    expect(asked).toEqual([]);
    expect(rows).toHaveLength(3);
  });
  it('KIND filing date can be a later amendment than the first DART filing (빅웨이브로보틱스: DART 5.4, KIND 7.1)', async () => {
    const asked: string[] = [];
    await collectHoldings([rec({ dates: { registrationFiled: '2026-12-01', listing: '2026-12-20' } })], raw, '2026-12-15', async n => { asked.push(n); return docs[n]; }, {});
    expect(asked[0]).toBe('20261117000109');
  });
  it('a document that cannot be read gives no rows for that offering instead of failing', async () => {
    expect(await collectHoldings([rec({})], raw, '2026-12-15', async () => undefined, {})).toEqual([]);
  });
});

describe('읽는 방법이 바뀌면 저장해 둔 결과를 다시 읽는다', () => {
  it('a cache entry from an older parser version is read again', async () => {
    const asked: string[] = [];
    const old: HoldingsCache = { '20261117000109': { final: { obligation: [], conditional: [], investment: [] }, issRceptNo: '20261123000249', iss: { obligationCancelled: false, conditionalCancelled: false, unsubscribedBy: [] } } };
    await collectHoldings([rec({})], raw, '2026-12-15', async n => { asked.push(n); return docs[n]; }, old);
    expect(asked).toEqual(['20261117000109', '20261123000249']);
    const again: string[] = [];
    await collectHoldings([rec({})], raw, '2026-12-15', async n => { again.push(n); return docs[n]; }, old);
    expect(again).toEqual([]);
  });
});

describe('신주인수권이 첫 증권신고서에만 있을 때 (빅웨이브로보틱스)', () => {
  it('reads the warrant from the first filing once, priced at the final offer price', async () => {
    const bw = { dart: [{ corpCode: '002', name: '빅웨이브로보틱스', rceptNo: '20260504000390', registrationFiled: '2026-05-04', underwriters: [], bandRceptNo: '20260914000379' }], results: [] };
    const first = '<DOCUMENT><P>신주인수권 행사가능주식수 100,000주 행사가능기간 상장일로부터 3개월 이후 18개월 이내 행사가격 확정공모가액</P></DOCUMENT>';
    const d: Record<string, string> = { '20260914000379': '<DOCUMENT><P>발행조건 확정</P></DOCUMENT>', '20260504000390': first };
    const asked: string[] = [];
    const cache: HoldingsCache = {};
    const r = rec({ name: '빅웨이브로보틱스', corpCode: '002', dates: { registrationFiled: '2026-07-01', listing: '2026-09-29' }, offer: { underwriters: ['유진투자증권(주)', '미래에셋증권'], finalPrice: 18_000 } });
    const rows = await collectHoldings([r], bw, '2026-12-18', async n => { asked.push(n); return d[n]; }, cache);
    expect(asked).toEqual(['20260914000379', '20260504000390']);
    expect(rows.find(x => x.kind === 'warrant')).toMatchObject({ broker: '유진', shares: 100_000, pricePerShare: 18_000, sellableFrom: '2026-12-29', until: '2028-03-29' });
    const again: string[] = [];
    await collectHoldings([r], bw, '2026-12-18', async n => { again.push(n); return d[n]; }, cache);
    expect(again).toEqual([]);
  });
});

describe('읽는 방법이 바뀌면 첫 증권신고서를 한 번 더 본다', () => {
  it('re-reads the first filing for offerings checked with an older warrant reader', async () => {
    const x = { dart: [{ corpCode: '003', name: '링크솔루션', rceptNo: '20250501000001', registrationFiled: '2025-05-01', underwriters: [], bandRceptNo: '20250520000002' }], results: [] };
    const first = '<DOCUMENT><P>대표주관회사가 취득할 수 있도록 45,000주에 관한 신주인수권계약을 체결하였습니다. 행사가능기간은 상장일부터 3개월 이후 18개월 이내입니다.</P></DOCUMENT>';
    const cache: HoldingsCache = { '20250520000002': { final: { obligation: [], conditional: [], investment: [] }, v: 4, firstChecked: true } };
    const asked: string[] = [];
    const r = rec({ name: '링크솔루션', corpCode: '003', dates: { registrationFiled: '2025-05-01', listing: '2025-06-10' }, offer: { underwriters: ['한화투자증권'], finalPrice: 10_000 } });
    const rows = await collectHoldings([r], x, '2026-12-18', async n => { asked.push(n); return n === '20250501000001' ? first : undefined; }, cache);
    expect(asked).toEqual(['20250501000001']);
    expect(rows.find(w => w.kind === 'warrant')).toMatchObject({ broker: '한화', shares: 45_000 });
  });
});
