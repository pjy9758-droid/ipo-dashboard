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

describe('신주인수권: 위험 요인·인수 사항에 문장으로만 적힌 경우', () => {
  const doc = (body: string) => `<DOCUMENT><P>${body}</P></DOCUMENT>`;
  it('reads "행사가능주식수는 …인 N주이고, 행사가격은 확정공모가액이며, 행사가능기간은 상장일부터 A개월 이후 B개월 이내" (링크솔루션)', () => {
    expect(parseFinalTermsHoldings(doc('대표주관회사가 금번 공모시 취득하는 신주인수권의 행사가능주식수는 공모주식수량의 5.0%인 45,000주이고, 행사가격은 확정공모가액이며, 행사가능기간은 상장일부터 3개월 이후 18개월 이내입니다.')).warrant)
      .toEqual({ shares: 45_000, fromMonths: 3, toMonths: 18 });
  });
  it('reads "대표주관회사가 취득할 수 있도록 해당 신주인수권 N주에 관한 계약" with the period nearby (엘리스, tranches start at 3 months)', () => {
    expect(parseFinalTermsHoldings(doc('대표주관회사가 취득할 수 있도록 해당 신주인수권 100,000주에 관한 계약을 체결하였습니다. 해당 계약에 따라 상장일로부터 3개월 이후 33,333주, 6개월 이후 33,333주, 12개월 이후 33,334주씩 각각 행사가능하며, 행사기간은 상장일로부터 18개월 이내입니다.')).warrant)
      .toEqual({ shares: 100_000, fromMonths: 3, toMonths: 18 });
  });
  it('reads "대표주관회사가 취득한 신주인수권 N주는 상장일로부터 A개월 이후 행사가능" and caps at 18 months (엠디바이스)', () => {
    expect(parseFinalTermsHoldings(doc('대표주관회사가 취득한 신주인수권 63,000주는 상장일로부터 3개월 이후 행사가능하며, 이는 추가적인 주식발행으로 이어질 수 있습니다.')).warrant)
      .toEqual({ shares: 63_000, fromMonths: 3, toMonths: 18 });
  });
  it('finds nothing when the filing says none was granted', () => {
    expect(parseFinalTermsHoldings(doc('증권인수업무규정에 따른 대표주관회사의 신주인수권 부여내역이 없습니다. 신주인수권을 행사하여 취득할 수 있는 주식의 수량은 공모주식수량의 10% 이내일 것')).warrant).toBeUndefined();
  });
});
