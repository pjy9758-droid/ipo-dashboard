import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseLockup, parseFinalTermsHoldings, parseIssuanceHoldings } from '../../collector/sources/eugene';

const fx = (f: string) => readFileSync(`tests/fixtures/dart/${f}`, 'utf-8');

describe('parseLockup', () => {
  it('reads months, years and days', () => {
    expect(parseLockup('상장 후 6개월')).toEqual({ months: 6 });
    expect(parseLockup('상장 후 1년')).toEqual({ months: 12 });
    expect(parseLockup('15일')).toEqual({ days: 15 });
    expect(parseLockup('-')).toBeUndefined();
  });
});

describe('parseFinalTermsHoldings (유캐스트, 유진 단독 대표주관)', () => {
  const h = parseFinalTermsHoldings(fx('final-ucast-20261117000109.xml'));
  it('상장주선인 의무인수분: 수량·금액·보유기간', () =>
    expect(h.obligation).toEqual({ shares: 24_000, amountKrw: 456_000_000, lockup: { months: 6 } }));
  it('의무배정 미달 시 1% 의무취득분 (조건부)', () =>
    expect(h.conditional).toEqual({ shares: 8_000, amountKrw: 152_000_000 }));
  it('상장 전 투자분: 주주별 매각제한 표의 유진투자증권 줄', () =>
    expect(h.investment).toEqual({ shares: 76_923, lockup: { months: 6 } }));
  it('신주인수권: 수량, 행사 가능 기간(상장 후 개월), 행사가격', () =>
    expect(h.warrant).toEqual({ shares: 40_000, fromMonths: 3, toMonths: 18, price: 19_000 }));
});

describe('parseFinalTermsHoldings (인벤테라, 공동주관에서 유진 몫)', () => {
  const h = parseFinalTermsHoldings(fx('final-inventera-20260319000436.xml'));
  it('takes only the 유진 row of the 의무인수 table', () =>
    expect(h.obligation).toEqual({ shares: 10_620, amountKrw: 176_292_000, lockup: { months: 12 } }));
  it('no 유진 1% 의무취득분, 투자분, 신주인수권', () => {
    expect(h.conditional).toBeUndefined();
    expect(h.investment).toBeUndefined();
    expect(h.warrant).toBeUndefined();
  });
});

describe('parseIssuanceHoldings', () => {
  it('유캐스트: 실권주를 인수해서 의무인수·의무취득 신주는 발행하지 않음', () =>
    expect(parseIssuanceHoldings(fx('issuance-ucast-20261123000249.xml'))).toEqual({
      obligationCancelled: true, conditionalCancelled: true, unsubscribed: 111_447, unsubscribedBy: ['유진투자증권', '신영증권'] }));
  it('코스모로보틱스: 실권 없음', () =>
    expect(parseIssuanceHoldings(fx('issuance-cosmo-20260430001330.xml'))).toEqual({
      obligationCancelled: false, conditionalCancelled: false, unsubscribedBy: [] }));
});
