import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseLockup, parseFinalTermsHoldings, parseIssuanceHoldings } from '../../collector/sources/holdings';

const fx = (f: string) => readFileSync(`tests/fixtures/dart/${f}`, 'utf-8');

describe('parseLockup', () => {
  it('reads months, years and days', () => {
    expect(parseLockup('상장 후 6개월')).toEqual({ months: 6 });
    expect(parseLockup('상장 후 1년')).toEqual({ months: 12 });
    expect(parseLockup('15일')).toEqual({ days: 15 });
    expect(parseLockup('-')).toBeUndefined();
  });
});

describe('parseFinalTermsHoldings (유캐스트, 단독 대표주관)', () => {
  const h = parseFinalTermsHoldings(fx('final-ucast-20261117000109.xml'));
  it('상장주선인 의무인수분: 회사별 수량·금액·보유기간', () =>
    expect(h.obligation).toEqual([{ firm: '유진투자증권㈜', shares: 24_000, amountKrw: 456_000_000, lockup: { months: 6 } }]));
  it('의무배정 미달 시 1% 의무취득분 (조건부)', () =>
    expect(h.conditional).toEqual([{ firm: '유진투자증권㈜', shares: 8_000, amountKrw: 152_000_000 }]));
  it('상장 전 투자분: 주주별 매각제한 표의 증권사 줄 전부 (주관사인지는 나중에 거른다)', () =>
    expect(h.investment).toEqual([
      { firm: '하나증권', shares: 110_912, lockup: { days: 15 } },   // 공모 후 보유 주식 수
      { firm: '유진투자증권', shares: 76_923, lockup: { months: 6 } }]));
  it('신주인수권: 수량, 행사 가능 기간(상장 후 개월), 행사가격', () =>
    expect(h.warrant).toEqual({ shares: 40_000, fromMonths: 3, toMonths: 18, price: 19_000 }));
});

describe('parseFinalTermsHoldings (인벤테라, 공동주관)', () => {
  const h = parseFinalTermsHoldings(fx('final-inventera-20260319000436.xml'));
  it('의무인수 표의 모든 회사, 정정 후 금액', () =>
    expect(h.obligation).toEqual([
      { firm: '엔에이치투자증권㈜', shares: 24_780, amountKrw: 411_348_000, lockup: { months: 12 } },
      { firm: '유진투자증권㈜', shares: 10_620, amountKrw: 176_292_000, lockup: { months: 12 } }]));
  it('1% 의무취득분, 투자분, 신주인수권 없음', () => {
    expect(h.conditional).toEqual([]);
    expect(h.investment).toEqual([]);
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
  it('리센스메디컬: reads how much of the institutional allocation went to lockup-committed institutions (with and without 15-day lockups)', () => {
    const x = parseIssuanceHoldings(fx('issuance-lisens-20260324000387.xml'));
    expect(x.lockupMin).toBeCloseTo(0.7251, 3);    // 6개월 23.94 + 3개월 30.40 + 1개월 18.17
    expect(x.lockupMax).toBeCloseTo(0.9416, 3);    // 미확약 5.84% 를 뺀 나머지
  });
});

describe('1% 의무취득분 표: 두 번째 증권사 줄은 합쳐진 칸(rowspan)이 빠져 칸이 하나 적다', () => {
  // 더핑크퐁컴퍼니·케이뱅크·알지노믹스 모양: 두 번째 줄의 금액(원)을 주식 수로 읽던 문제
  // 더핑크퐁컴퍼니 발행조건확정 원문 모양: 증권의 종류와 비고 두 칸이 합쳐져 둘째 줄은 칸이 셋뿐
  const xml = `<TABLE><TR><TH>취득자</TH><TH>증권의 종류</TH><TH>취득수량(주2)</TH><TH>취득금액</TH><TH>비고</TH></TR>
    <TR><TD>미래에셋증권㈜</TD><TD ROWSPAN="2">기명식보통주</TD><TD>12,500</TD><TD>475,000,000</TD><TD ROWSPAN="2">의무배정 수량 미달시 공동대표주관회사의 의무 취득분</TD></TR>
    <TR><TD>삼성증권㈜</TD><TD>7,500</TD><TD>285,000,000</TD></TR><TR><TD>합계</TD><TD>20,000</TD><TD>760,000,000</TD><TD>-</TD></TR>
    <TR><TD colspan="4">의무배정수량 미달 시에만 취득</TD></TR></TABLE>`;
  it('reads shares and amount from the shifted row', () => {
    expect(parseFinalTermsHoldings(xml).conditional).toEqual([
      { firm: '미래에셋증권㈜', shares: 12500, amountKrw: 475000000 },
      { firm: '삼성증권㈜', shares: 7500, amountKrw: 285000000 }]);
  });
});
