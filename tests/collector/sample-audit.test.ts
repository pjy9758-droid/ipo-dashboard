import { describe, expect, it } from 'vitest';
import { itemsOf, missing, pickSample, type Item } from '../../collector/sources/sample-audit';
import { rec } from '../helpers/record';

const r = (i: number, x: object = {}) => rec({ id: `c${i}`, name: `회사${i}`, corpCode: `${i}`, listingType: 'general', dates: { listing: '2024-05-01' }, offer: { finalPrice: 14100, priceBandLow: 12000, priceBandHigh: 14000, amountKrw: 29_610_000_000 }, results: { retailCompetition: 1251.29 }, statements: [{ year: 2024, interim: true, revenue: 7 }, { year: 2023, revenue: 38882, operatingIncome: -457, netIncome: 12849 }], ...x } as never);
describe('매주 무작위 회사의 화면 값을 원문에서 찾아본다', () => {
  it('날짜마다 다른 회사를 고르고, 같은 날이면 같은 회사다', () => {
    const R = Array.from({ length: 300 }, (_, i) => r(i)), a = pickSample(R, '2027-01-03', 30).map(x => x.id); expect(a).toHaveLength(30); expect(pickSample(R, '2027-01-03', 30).map(x => x.id)).toEqual(a);
    expect(pickSample(R, '2027-01-10', 30).filter(x => a.includes(x.id)).length).toBeLessThan(12); expect(pickSample([r(1, { dates: {} })], '2027-01-03', 30)).toEqual([]);
  });
  it('원문은 읽기 프로그램을 거치지 않고 숫자만 찾는다. 재무는 원, 천원, 백만원 어느 단위로 적혀도 된다', () => {
    const items = itemsOf(r(1)); expect(items.map((i: Item) => i.label)).toEqual(['공모가', '희망가 하단', '희망가 상단', '공모금액', '일반경쟁률', '2023년 매출액', '2023년 영업이익', '2023년 순이익']);
    const doc = '확정공모가액 14,100원 (12,000원 ~ 14,000원) 총액 29,610,000,000원 경쟁률 1,251.29 : 1 매출액 38,882,123,456 영업손실 (457,001) 순이익 12,849';
    expect(missing(items, doc)).toEqual([]); expect(missing(items, doc.replace('14,100', '14,200').replace('(457,001)', '(4,570)')).map(i => i.label)).toEqual(['공모가', '2023년 영업이익']);
  });
});
