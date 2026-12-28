import { describe, it, expect } from 'vitest';
import { applyBandFill, loadBandFill } from '../../collector/sources/band-fill';
import { loadRecords } from '../../src/lib/data';
import type { IpoRecord } from '../../src/lib/types';

const r = (offer: object) => ({ id: 'a', name: '가', offer: { underwriters: [], ...offer } }) as unknown as IpoRecord;
describe('희망공모가 보충 (예전에 원문을 받지 못해 빈 채로 남은 회사)', () => {
  it('상단이 없을 때만 신고서에서 읽은 범위를 넣고, 확정가도 빈 때만 넣는다', () => {
    const fill = { a: { lo: 16000, hi: 27000, fin: 27000, r: '20171019000373' } };
    expect(applyBandFill([r({ priceBandLow: 27000 })], fill)[0].offer).toMatchObject({ priceBandLow: 16000, priceBandHigh: 27000, finalPrice: 27000 });
    expect(applyBandFill([r({ priceBandLow: 1, priceBandHigh: 2, finalPrice: 3 })], fill)[0].offer).toMatchObject({ priceBandLow: 1, priceBandHigh: 2, finalPrice: 3 });
    expect(applyBandFill([r({ finalPrice: 5 })], {})[0].offer.priceBandHigh).toBeUndefined();
  });
  it('보충 목록은 근거가 있고 말이 된다: 접수번호, 하단 < 상단 ≤ 하단의 두 배', () => {
    const f = Object.values(loadBandFill()); expect(f.length).toBeGreaterThan(90);
    for (const x of f) { expect(x.r).toMatch(/^\d{14}$|^https:/); expect(x.lo).toBeLessThan(x.hi); expect(x.hi).toBeLessThanOrEqual(x.lo * 2); }
  });
  it('2016년 이후 상장한 일반 기업의 공모가 위치를 거의 모두 안다', () => {
    const m = loadRecords().filter(x => x.listingType === 'general' && (x.dates.listing ?? '') >= '2016' && x.dates.listing! <= '2026-12-28' && (x.offer.finalPrice == null || x.offer.priceBandLow == null || x.offer.priceBandHigh == null));
    expect(m.map(x => x.name)).toEqual(expect.not.arrayContaining(['HD현대중공업', '롯데렌탈', '넷마블', '티슈진', '피비파마'])); expect(m.length).toBeLessThanOrEqual(3);
  });
});
