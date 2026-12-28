import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseIssuanceReport, latestFull, stale, settle } from '../../collector/sources/final-terms';
import { parseOfferingTerms } from '../../collector/sources/dart-terms';
import { decodeDartXml } from '../../collector/sources/dart';

const fx = (f: string) => decodeDartXml(new Uint8Array(readFileSync(`tests/fixtures/dart/${f}`)));

describe('증권발행실적보고서', () => {
  it('배정, 청약일, 납입일, 인수금액을 읽는다 (리센스메디컬)', () => {
    const x = parseIssuanceReport(fx('issuance-lisens-20260324000387.xml'));
    expect(x.a).toEqual({ institution: [1_050_000, 75], retail: [350_000, 25] });
    expect(x.s).toEqual(['2026-03-19', '2026-03-20']);
    expect(x.p).toBe('2026-03-24');
    expect(x.u).toEqual([['KB증권(주)', 700_000, 7_700_000_000], ['한국투자증권(주)', 700_000, 7_700_000_000]]);
  });
  it("기관과 일반을 합친 '일반공모' 줄은 일반 배정이 아니다 (두산밥캣 2016)", () => {
    const x = parseIssuanceReport(fx('issuance-2016-euckr-20161114000500.xml'));
    expect(x.a).toBeUndefined();
    expect(x.s).toEqual(['2016-11-08', '2016-11-09']);
    expect(x.u!.reduce((t, m) => t + m[2], 0)).toBe(900_845_400_000);
  });
});

describe('마지막 전체 문서', () => {
  const items: [string, string][] = [['20260324000500', '투자설명서'], ['20260301000001', '증권신고서(지분증권)'], ['20260320000002', '[발행조건확정]증권신고서(지분증권)'], ['20260315000003', '[기재정정]증권신고서(지분증권)'],
    ['20260318000009', '[첨부정정]증권신고서(지분증권)'], ['20260318000010', '투자설명서(일괄신고)'], ['20260901000001', '투자설명서'], ['20260322000001', '증권신고서(합병)']];
  it('상장일까지 나온 투자설명서와 기재정정 신고서 가운데 가장 나중 것', () => {
    expect(latestFull(items, '2026-03-01', '2026-04-01')).toBe('20260324000500');
    expect(latestFull(items.slice(1), '2026-03-01', '2026-04-01')).toBe('20260315000003');   // 조건만 담은 확정 문서는 아니다
    expect(latestFull([], '2026-03-01', '2026-04-01')).toBeUndefined();
  });
});

describe('새 정정본만 다시 읽기', () => {
  it('읽은 문서가 옛 것이면 빼고, 새 문서에서 못 찾으면 앞서 읽은 값을 지킨다', () => {
    const byId: Record<string, { v?: number; none?: true }> = { a: { v: 1 }, b: { v: 2 }, c: { v: 3 } }, last = new Map([['a', '2'], ['b', '2'], ['c', '9']]);
    const cut = stale(byId, { a: '1', b: '2' }, last);
    expect(Object.keys(cut)).toEqual(['b']);
    const read = { b: '2', a: '1' } as Record<string, string>;
    const out = settle(byId, { ...cut, a: { none: true } }, read, last, new Set(['2']));
    expect(out).toEqual({ a: { v: 1 }, b: { v: 2 }, c: { v: 3 } });
    expect(read).toEqual({ a: '2', b: '2' });   // c는 아직 못 읽었으니 다음에 다시
  });
});

describe('배정 문장', () => {
  it('일반투자자라고 적은 곳도 읽고, 일반 몫을 기관으로 읽지 않는다', () => {
    expect(parseOfferingTerms('<P>① 기관투자자(벤처기업투자신탁 포함) : 총 공모주식의 75.0% (6,375,000주) 를 배정합니다.② 일반투자자 : 총 공모주식의 25.0% (2,125,000주) 를 배정합니다.</P>').allotment)
      .toEqual({ institution: { pct: [75, 75], shares: [6375000, 6375000] }, retail: { pct: [25, 25], shares: [2125000, 2125000] } });
    expect(parseOfferingTerms('<P>기관투자자에게 배정하며 일반청약자 : 총 공모주식의 25% (440,000주)</P>').allotment).toEqual({ retail: { pct: [25, 25], shares: [440000, 440000] } });
  });
  it('문장이 없으면 배정 표에서 읽는다', () => {
    expect(parseOfferingTerms('<TD>우리사주조합</TD><TD>100,000주</TD><TD>5.68%</TD><TD>일반청약자</TD><TD>440,000주</TD><TD>25.00%</TD><TD>기관투자자</TD><TD>1,220,000주</TD><TD>69.32%</TD>').allotment)
      .toEqual({ employee: { pct: [5.68, 5.68], shares: [100000, 100000] }, retail: { pct: [25, 25], shares: [440000, 440000] }, institution: { pct: [69.32, 69.32], shares: [1220000, 1220000] } });
  });
});
