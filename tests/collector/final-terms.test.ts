import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseIssuanceReport, latestFull, stale, settle, rereadDoc, shortAllotment, updateFinalTerms, offeredShares } from '../../collector/sources/final-terms';
import { applyFinal } from '@/lib/final-terms';
import { parseOfferingTerms, wholeAllotment } from '../../collector/sources/dart-terms';
import { decodeDartXml, parseDemandDates } from '../../collector/sources/dart';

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

describe('앞뒤가 안 맞는 값을 다시 읽을 문서', () => {
  const items: [string, string][] = [['20241106000175', '증권신고서(지분증권)'], ['20241219000047', '투자설명서'], ['20250117000291', '[발행조건확정]증권신고서(지분증권)'], ['20250117000296', '[기재정정]투자설명서'], ['20250610000001', '투자설명서']];
  const r = (o: object = {}) => ({ id: 'a', dates: { registrationFiled: '2024-11-06', demandForecastStart: '2024-12-05', demandForecastEnd: '2024-12-11', subscriptionStart: '2025-01-20', listing: '2025-02-04' }, offer: {}, ...o }) as never;
  it('수요예측 날짜는 일정이 없는 발행조건확정이 아니라 마지막 전체 문서에서 찾는다 (아이지넷)', () => {
    expect(rereadDoc(r(), items, '20250117000291')).toBe('20250117000296');
    expect(rereadDoc(r(), [], '20250117000291')).toBe('20250117000291');   // 공시 목록이 없으면 조건 문서라도
  });
  it('배정에서 일반이나 기관 몫이 빠진 곳을 찾는다 (피지티)', () => {
    const al = (a: object) => shortAllotment(r({ offer: { allotment: a } })), g = (x: number, y = x) => ({ pct: [x, y], shares: [1, 1] });
    expect(al({ institution: g(25, 30) })).toBe(true); expect(al({ institution: g(60), employee: g(20) })).toBe(true);
    expect(al({ institution: g(70, 75), retail: g(25, 30) })).toBe(false); expect(shortAllotment(r())).toBe(false);
  });
  it('빠진 배정은 신고서에서 다시 읽어 채우고, 합이 안 맞으면 쓰지 않으며, 한 번 읽은 문서는 다시 받지 않는다', async () => {
    const g = (x: number, y = x) => ({ pct: [x, y], shares: [1, 1] }), bad = r({ offer: { shares: 1400000, allotment: { institution: g(25, 30) } } }), asked: string[] = [];
    const text = (n: string) => (n === 'full' ? '① 기관투자자: 총 공모주식의 70.00%(980,000주)를 배정합니다.' : '① 기관투자자: 총 공모주식의 70.00% ~ 75.00%(980,000주 ~ 1,050,000주)를 배정합니다. ② 일반청약자 : 총 공모주식의 25.00%~30.00%(350,000주 ~ 420,000주)를 배정합니다.');
    const run = (prev: Parameters<typeof updateFinalTerms>[1]) => updateFinalTerms([bad], prev, () => ({ allot: ['full', 'terms'] }), async n => { asked.push(n); return text(n); }, 5);
    const f = await run({}); expect(asked).toEqual(['full', 'terms']);
    expect(applyFinal([bad], f)[0].offer.allotment).toEqual({ institution: { pct: [70, 75], shares: [980000, 1050000] }, retail: { pct: [25, 30], shares: [350000, 420000] } });
    await run(f); expect(asked).toHaveLength(2);
    expect(applyFinal([r({ offer: { allotment: { institution: g(75), retail: g(25) } } })], f)[0].offer.allotment!.institution!.pct).toEqual([75, 75]);   // 신고서 값이 온전하면 그것을 쓴다
  });
});

describe('배정 전체 읽기', () => {
  const old = '모집 세부내역 우리사주조합 주1) 932,800주(20.0%) 24,000원 일반투자자 932,800주(20.0%) 22원 기관투자자 주2) 2,798,400주(60.0%) 67원 합계 4,664,000주(100.0%)';
  it('2016~2018년 서식: 주식수 뒤 괄호에 비율이 있는 표 (에스티팜)', () => {
    expect(wholeAllotment(old, 4664000)).toEqual({ employee: { pct: [20, 20], shares: [932800, 932800] }, institution: { pct: [60, 60], shares: [2798400, 2798400] }, retail: { pct: [20, 20], shares: [932800, 932800] } });
  });
  it('신주 몫이나 정정 전처럼 총 공모주식수와 안 맞는 표는 고르지 않는다', () => {
    const part = ' 구주매출 우리사주조합 93,280주(20.0%) 일반투자자 93,280주(20.0%) 기관투자자 279,840주(60.0%)';
    expect(wholeAllotment(old + part, 4664000)!.institution!.shares).toEqual([2798400, 2798400]);
    expect(wholeAllotment(part, 4664000)).toBeUndefined();
  });
  it('범위로 적힌 표에서 공모 전체의 몫을 읽는다: 신주·구주로 나눈 표의 몫은 쓰지 않는다 (이나인페이 2026-12-31)', () => {
    const t = '우리사주조합 96,000주 1.5% 7,500원 720,000,000원 우선 배정 일반청약자 1,600,000주~ 1,920,000주 25.0%~ 30.0% 12,000,000,000원~ 14,400,000,000원 주3), 주4) 기관투자자 4,384,000주~ 4,704,000주 68.5%~ 73.5% 32,880,000,000원'
      + ' 우리사주조합 43,500주 1.5% 7,500원 일반청약자 725,000주~ 870,000주 25.0%~ 30.0% 기관투자자 1,986,500주~ 2,131,500주 68.5%~ 73.5%', part = { employee: { pct: [1.5, 1.5], shares: [43500, 43500] } } as never;
    expect(wholeAllotment(t, 6400000, part)).toEqual({ employee: { pct: [1.5, 1.5], shares: [96000, 96000] }, retail: { pct: [25, 30], shares: [1600000, 1920000] }, institution: { pct: [68.5, 73.5], shares: [4384000, 4704000] } });
  });
  it('합이 100%가 안 되면 쓰지 않는다', () => expect(wholeAllotment('일반투자자 300,000주(20.0%) 기관투자자 1,050,000주(70.0%)', 1500000)).toBeUndefined());
  it('총 주식수가 비었으면 이미 읽은 몫에서 셈하고, 나뉜 표에 없는 몫은 읽어 둔 값을 쓴다 (지누스, 삼성바이오로직스)', () => {
    const g = (p: number, n: number) => ({ pct: [p, p] as [number, number], shares: [n, n] as [number, number] });
    expect(wholeAllotment('일반청약자 483,340주 20.00% 기관투자자 1,933,360주 80.00% 일반청약자 131,818주 20.00%', undefined, { retail: g(20, 483340) })!.institution).toEqual(g(80, 1933360));
    expect(wholeAllotment('일반청약자 3,308,261 주 20.00% 기관투자자 9,924,780 주 60.00% 우리사주조합 2,205,512 주 20.00%', 16541302, { employee: g(20, 3308261), institution: g(60, 9924780) })).toEqual({ employee: g(20, 3308261), institution: g(60, 9924780), retail: g(20, 3308261) });
  });
  it('문장이 고위험고수익 몫을 뺀 비율이면 표의 비율을 쓰고, 정정 뒤 주식수와 어긋난 비율은 주식수로 셈한다 (팬젠, 서플러스글로벌)', () => {
    expect(wholeAllotment('일반투자자 330,000주(20.0%) 기관투자자 1,320,000주(80.0%) 기관투자자 : 총 공모주식의 70.0%(1,155,000주)', 1650000)!.institution!.pct).toEqual([80, 80]);
    expect(wholeAllotment('우리사주조합 152,000주(3.5%) 일반투자자 930,000주(20.0%) 기관투자자 3,568,000주(76.7%)', 4650000)!.employee!.pct).toEqual([3.3, 3.3]);
  });
});

describe('수요예측 일시의 다른 표기', () => {
  it('숫자와 년월일 사이가 벌어진 것 (애경산업), 끝 날짜에 연도가 없는 것 (바이오노트)', () => {
    expect(parseDemandDates('수요예측 일시 2018 년 3 월 7 일 (수) ~ 2018 년 3 월 8 일 (목)')).toEqual({ start: '2018-03-07', end: '2018-03-08' });
    expect(parseDemandDates('수요예측 일시 2022년 12월 08일(목) ~ 12월 09일(금) 주3)')).toEqual({ start: '2022-12-08', end: '2022-12-09' });
    expect(parseDemandDates('수요예측 일시 2026년 12월 31일(목) ~ 1월 5일(화)')).toEqual({ start: '2026-12-31', end: '2027-01-05' });
  });
  it('총 공모주식수는 확정 공모금액을 공모가로 나눈 값, 아직 없으면 신고서의 주식수', () => {
    expect(offeredShares({ offer: { shares: 4650000, amountKrw: 35200000000, finalPrice: 8000 } } as never)).toBe(4400000);
    expect(offeredShares({ offer: { shares: 1400000 } } as never)).toBe(1400000);
  });
});
