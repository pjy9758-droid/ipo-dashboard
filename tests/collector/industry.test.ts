import { describe, it, expect } from 'vitest';
import { parseCompanyIndustry, updateIndustry } from '../../collector/sources/industry';
import { rec } from '../helpers/record';

describe('parseCompanyIndustry', () => {
  it('reads induty_code from DART company.json', () => {
    expect(parseCompanyIndustry({ status: '000', corp_name: '가', induty_code: '26111' })).toBe('26111');
    expect(parseCompanyIndustry({ status: '013' })).toBeUndefined();
  });
});

describe('updateIndustry', () => {
  const recs = [
    rec({ id: 'a', name: '가나', corpCode: '001', dates: { listing: '2020-03-01' } }),
    rec({ id: 'b', name: '다라', dates: { listing: '2018-05-01' } }),                    // 회사번호 없음 → 종목코드로 찾음
    rec({ id: 'c', name: '마바', dates: { listing: '2019-01-01' } }),                    // 찾을 길 없음
    rec({ id: 's', name: '스팩', listingType: 'spac', corpCode: '009', dates: { listing: '2020-01-01' } }),
    rec({ id: 'p', name: '심사중', corpCode: '008', dates: { preReviewFiled: '2026-01-01' } }),
  ];
  it('fills codes of general and SPAC-merger listings, by corp code or stock code, once', async () => {
    const calls: string[] = [];
    const out = await updateIndustry(recs, {}, n => (n === '다라' ? '123450' : undefined), sc => (sc === '123450' ? '002' : undefined),
      async c => { calls.push(c); return ({ '001': '26111', '002': '21210' } as Record<string, string>)[c]; }, 100);
    expect(out).toEqual({ a: '26111', b: '21210' });
    expect(calls).toEqual(['001', '002']);
    const again: string[] = [];
    await updateIndustry(recs, out, () => undefined, () => undefined, async c => { again.push(c); return undefined; }, 100);
    expect(again).toEqual([]);
  });
});
