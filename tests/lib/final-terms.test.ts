import { describe, it, expect } from 'vitest';
import { applyFinal } from '@/lib/final-terms';
import { cleanRecords } from '@/lib/clean';
import { rec } from '../helpers/record';

const base = () => rec({ id: 'z', name: '제논', dates: { registrationFiled: '2026-10-07', subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15', listing: '2026-12-24' },
  offer: { finalPrice: 8000, amountKrw: 14_080_000_000, allotment: { institution: { pct: [25, 25], shares: [440000, 440000] } } } });

describe('발행실적보고서 값을 얹는다', () => {
  it('배정은 실적보고서의 최초 배정으로 바꾼다 (일반 몫 25%가 기관 자리에 있던 곳)', () => {
    const a = applyFinal([base()], { z: { a: { employee: [100000, 5.68], institution: [1220000, 69.32], retail: [440000, 25] } } })[0].offer.allotment!;
    expect(a.institution).toEqual({ pct: [69.32, 69.32], shares: [1220000, 1220000] });
    expect(a.retail!.shares[0]).toBe(440000);
    expect(a.employee!.pct[0]).toBe(5.68);
  });
  it('청약일과 납입일을 바로잡되, 상장일과 어긋난 연도 오타는 쓰지 않는다', () => {
    const d = applyFinal([base()], { z: { s: ['2026-12-15', '2026-12-16'], p: '2026-12-18' } })[0].dates;
    expect([d.subscriptionStart, d.subscriptionEnd, d.payment]).toEqual(['2026-12-15', '2026-12-16', '2026-12-18']);
    expect(applyFinal([base()], { z: { s: ['2006-12-15', '2006-12-16'] } })[0].dates.subscriptionStart).toBe('2026-12-14');
  });
  it('확정 뒤에 나온 정정의 경쟁률을 쓴다', () => {
    const r = { ...base(), results: { institutionalCompetition: 0 } };
    expect(applyFinal([r], { z: { ic: 1538.12 } })[0].results.institutionalCompetition).toBe(1538.12);
  });
});

describe('원문 오타 바로잡기', () => {
  const one = (r: Parameters<typeof rec>[0]) => cleanRecords([rec(r)])[0];
  it('공모금액이 천원 단위로 적혔거나 비었으면 주식수 × 공모가', () => {
    expect(one({ id: 'a', dates: { listing: '2024-08-22' }, listingType: 'spac', offer: { finalPrice: 2000, shares: 6_500_000, amountKrw: 13_000_000 } }).offer.amountKrw).toBe(13_000_000_000);
    expect(one({ id: 'b', dates: { listing: '2021-06-11' }, offer: { finalPrice: 14000, shares: 6_000_000 } }).offer.amountKrw).toBe(84_000_000_000);
    expect(one({ id: 'c', dates: {}, offer: { shares: 6_000_000 } }).offer.amountKrw).toBeUndefined();   // 확정 전
  });
  it('인수단 한 곳의 금액만 터무니없으면 인수 주식수대로 나눈다', () => {
    const y = one({ id: 'q', dates: { listing: '2021-07-22' }, offer: { finalPrice: 25000, amountKrw: 53_333_325_000, syndicate: [{ name: '삼성증권', shares: 1_813_333, amount: 366_266_660_000 }, { name: 'NH투자증권', shares: 320_000, amount: 6_400_000_000 }] } }).offer.syndicate!;
    expect(y.map(m => m.amount)).toEqual([45_333_325_000, 8_000_000_000]);
  });
  it('희망가 하단에 0이 하나 더 붙은 오타', () => {
    const o = one({ id: 'h', dates: {}, offer: { priceBandLow: 220000, priceBandHigh: 26000, finalPrice: 22000 } }).offer;
    expect([o.priceBandLow, o.priceBandHigh]).toEqual([22000, 26000]);
  });
  it('공모를 먼저 하고 심사를 나중에 받은 리츠는 한 회사로 합친다', () => {
    const out = cleanRecords([
      rec({ id: 'r1', name: '롯데리츠', listingType: 'reit', reviewOutcome: 'approved', dates: { preReviewFiled: '2019-10-15', reviewResult: '2019-10-23', listing: '2019-10-30' }, preReview: { sponsors: ['한국투자증권(주)'], result: '상장 승인' } }),
      rec({ id: 'r2', name: '롯데리츠', listingType: 'reit', dates: { registrationFiled: '2019-08-07', subscriptionStart: '2019-10-08', listing: '2019-10-30' }, offer: { finalPrice: 5000, amountKrw: 429_922_000_000 } }),
      rec({ id: 'x1', name: '다른리츠', listingType: 'reit', dates: { preReviewFiled: '2019-10-15' } }),
    ]);
    expect(out.map(r => r.id)).toEqual(['r2', 'x1']);
    expect(out[0].dates).toMatchObject({ preReviewFiled: '2019-10-15', reviewResult: '2019-10-23', registrationFiled: '2019-08-07', listing: '2019-10-30' });
    expect(out[0].reviewOutcome).toBe('approved');
    expect(out[0].offer.finalPrice).toBe(5000);
  });
});

describe('발행실적보고서의 배정 주식수 오타', () => {
  it('주식수가 비율과 안 맞으면 총 공모주식수와 비율로 다시 센다 (스튜디오드래곤 1,000배, 하이제6호 자리 바뀜)', () => {
    const r = { id: 'z', name: '드래곤', listingType: 'general', dates: {}, offer: { shares: 6_000_000 }, results: {} } as never;
    const a = applyFinal([r], { z: { a: { employee: [120_000_000, 2], institution: [4_680_000, 78], retail: [1_200_000_000, 20] } } })[0].offer.allotment!;
    expect([a.employee!.shares[0], a.institution!.shares[0], a.retail!.shares[0]]).toEqual([120_000, 4_680_000, 1_200_000]);
  });
  const go = (offer: object, x: object) => applyFinal([{ id: 'z', name: '가', listingType: 'general', dates: {}, offer, results: {} } as never], { z: { a: x } } as never)[0].offer.allotment!;
  it('기준은 확정 공모금액 ÷ 공모가: 정정 전 주식수와 달라도 멀쩡한 값은 건드리지 않는다', () => {
    const a = go({ shares: 2_300_000, finalPrice: 10_000, amountKrw: 18_400_000_000 }, { institution: [1_472_000, 80], retail: [368_000, 20] }); expect([a.institution!.shares[0], a.retail!.shares[0]]).toEqual([1_472_000, 368_000]);
  });
  it('공모금액이 천원 단위로 잘못 저장됐어도 주식수에 맞으면 그대로 둔다 (하이제7호스팩)', () => {
    const a = go({ shares: 5_000_000, finalPrice: 2000, amountKrw: 5_000_000 }, { institution: [3_750_000, 75], retail: [1_250_000, 25] }); expect(a.institution!.shares[0]).toBe(3_750_000);
  });
  it('기관과 일반의 비율을 서로 바꿔 적었으면 제자리로 돌리고 주식수는 그대로 둔다 (파두, 엔켐)', () => {
    const a = go({ shares: 6_250_000 }, { employee: [350_000, 5.6], institution: [4_337_500, 25], retail: [1_562_500, 69.4] });
    expect([a.institution, a.retail]).toEqual([{ pct: [69.4, 69.4], shares: [4_337_500, 4_337_500] }, { pct: [25, 25], shares: [1_562_500, 1_562_500] }]);
  });
});

describe('공모금액', () => {
  it('보고서의 단가가 공모가와 같으면 인수금액 합계를 쓴다 (이노메트리: 우리사주 몫이 빠져 있었다). 다르면 보고서 오타라 쓰지 않는다', () => {
    const go = (u: [string, number, number][]) => applyFinal([{ id: 'z', name: '가', listingType: 'general', dates: {}, offer: { finalPrice: 26000, amountKrw: 30_422_000_000 }, results: {} } as never], { z: { u } })[0].offer.amountKrw;
    expect(go([['가', 1_206_277, 31_363_202_000]])).toBe(31_363_202_000); expect(go([['가', 1_206_277, 31_363_202]])).toBe(30_422_000_000);
  });
});
