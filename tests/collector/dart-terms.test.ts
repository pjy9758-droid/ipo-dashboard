import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseOfferingTerms, parseSummaryFinancials } from '../../collector/sources/dart-terms';

const doc = readFileSync('tests/fixtures/dart/prospectus-mds-20261211000519.xml', 'utf-8');

describe('parseOfferingTerms', () => {
  const t = parseOfferingTerms(doc);
  it('group allotment uses the last (corrected) statement', () => expect(t.allotment).toEqual({
    institution: { pct: [75, 75], shares: [1687500, 1687500] },
    retail: { pct: [25, 25], shares: [562500, 562500] },
  }));
  it('a range before the demand forecast is kept as a range', () =>
    expect(parseOfferingTerms('<P>일반청약자 : 총 공모주식의 25% ~ 30%(562,500주 ~ 675,000주)를 배정합니다.</P>').allotment)
      .toEqual({ retail: { pct: [25, 30], shares: [562500, 675000] } }));
  it('employee stock ownership allotment', () =>
    expect(parseOfferingTerms('<P>③ 우리사주조합 : 총 공모주식의 4.5%(391,500주)를 배정합니다.</P>').allotment)
      .toEqual({ employee: { pct: [4.5, 4.5], shares: [391500, 391500] } }));
  it('deposit rates and refund date', () => {
    expect(t.depositRate).toEqual({ institution: 0, retail: 50 });
    expect(t.refundDate).toBe('2026-12-17');
  });
  it('nothing found → empty', () => expect(parseOfferingTerms('<P>없음</P>')).toEqual({}));
});

describe('parseSummaryFinancials', () => {
  const f = parseSummaryFinancials(doc)!;
  it('annual columns only, latest first, in 백만원', () => {
    expect(f.map(p => p.year)).toEqual([2025, 2024, 2023]);
    expect(f[0]).toEqual({ year: 2025, revenue: 97972, operatingIncome: 7574, netIncome: 6512, assets: 87468,
      currentAssets: 27605, currentLiabilities: 18138, liabilities: 33650, capital: 1095, equity: 53818 });
  });
  it('the latest interim column is kept separately for share counts', () =>
    expect(parseSummaryFinancials(doc, { interim: true })![0]).toMatchObject({ year: 2026, interim: true, capital: 2595 }));
  it('천원 unit is converted', () => {
    const html = `<P>(단위: 천원)</P><TABLE><TR><TD>구 분</TD><TD>2025년(제3기)</TD></TR><TR><TD>회계처리기준</TD><TD>K-IFRS</TD></TR>
      <TR><TD>자산총계</TD><TD>5,000,000</TD></TR><TR><TD>매출액</TD><TD>(1,234,567)</TD></TR></TABLE>`;
    expect(parseSummaryFinancials(html)).toEqual([{ year: 2025, assets: 5000, revenue: -1235 }]);
  });
  it('no table → undefined', () => expect(parseSummaryFinancials('<P>없음</P>')).toBeUndefined());
});

describe('listing track', () => {
  const doc = (body: string) => `<DOCUMENT><BODY><P>${body}</P></BODY></DOCUMENT>`;
  it('기술특례 when the company says so, not from generic rule text', () => {
    expect(parseOfferingTerms(doc('당사는 기술특례상장기업으로 이를 감안하여 과거 기술특례상장 인수수수료율과 비교')).track).toBe('tech');
    expect(parseOfferingTerms(doc('상장심사수수료 0 기술평가특례기업으로서 면제')).track).toBe('tech');
    expect(parseOfferingTerms(doc('상장일부터 6개월(기술성장기업 또는 제31조제1항에 따른 신속이전기업은 1년으로 한다)')).track).toBe('general');
  });
  it('성장성 추천, 이익미실현, 사업모델 특례', () => {
    expect(parseOfferingTerms(doc('본 공모는 코스닥시장 상장규정에 따른 성장성 추천 특례로 상장을 추진')).track).toBe('growth');
    expect(parseOfferingTerms(doc('당사는 이익미실현기업 상장 요건으로 상장을 추진합니다')).track).toBe('unprofitable');
    expect(parseOfferingTerms(doc('당사는 사업모델 특례상장 제도를 통해')).track).toBe('bizmodel');
    expect(parseOfferingTerms(doc('공모가는 산업 성장성 및 영업환경 변화에 따라')).track).toBe('general');
  });
  it('real filing: 뷰노 is 기술특례', () => {
    expect(parseOfferingTerms(readFileSync('tests/fixtures/dart/demand-20210215001076.xml', 'utf-8')).track).toBe('tech');
    expect(parseOfferingTerms(readFileSync('tests/fixtures/dart/demand-20260119000297.xml', 'utf-8')).track).toBe('general');
  });
  it('"기술성장기업에 해당하지 않습니다" is not a tech listing', () => {
    expect(parseOfferingTerms(doc('주2) 당사는 기술성장기업에 해당하지 않습니다. 공모')).track).toBe('general'); expect(parseOfferingTerms(doc('공모 시 기술성장기업에 해당하는 경우 유예')).track).toBe('general');
  });
  it('reads 기술성장기업에 해당 in the lock-up section, but not the rule it quotes', () => {
    expect(parseOfferingTerms(doc('공모 후 최대주주 등이 보유한 13,039,830주는 코스닥시장규정 제26조1항제1호에 의거한 기술성장기업에 해당하므로 상장일로부터 1년간 의무보유 설정됩니다.')).track).toBe('tech');
    expect(parseOfferingTerms(doc('공모 후 「코스닥시장 상장규정」 제26조 제1항 제1호에 의거한 기술성장기업에 해당하므로 1년간 의무보유')).track).toBe('tech');
    expect(parseOfferingTerms(doc('공모 시 상장규정: 상장일부터 6개월(기술성장기업 또는 제31조제1항에 따른 신속이전기업은 1년으로 한다)')).track).toBe('general');
  });
});

describe('listing track: 2025 wording (실제 신고서 문장)', () => {
  const doc = (body: string) => `<P>공모 개요</P><P>${body}</P>`;
  const table = '[코스닥시장 상장예비심사 신청기업 유형별 주요 외형요건 비교] 구 분 일반기업(벤처기업 포함) 기술성장기업 수익성ㆍ매출액 기준 시장평가ㆍ성장성기준 전문평가 (기술/사업모델) 성장성 추천 주식 분산';
  it('the requirements comparison table alone is not 성장성 추천', () =>
    expect(parseOfferingTerms(doc(table)).track).toBe('general'));
  it('기술성장특례 요건을 기반으로 / 기술평가특례 기준에 부합 → 기술특례 (오름테라퓨틱·이뮨온시아·알지노믹스)', () => {
    expect(parseOfferingTerms(doc(`${table} 당사는 코스닥시장 기술성장특례 요건을 기반으로 상장을 추진하기 위해 기술평가를 신청하였으며`)).track).toBe('tech');
    expect(parseOfferingTerms(doc('당사는 외부 전문평가 기관으로부터 사전 기술평가를 진행 후 기술성장기업 중 기술평가특례 기준에 부합하여')).track).toBe('tech');
  });
  it('기술성장특례를 적용한 기술성장기업으로서 / 혁신기술기업 → 기술특례 (아이스티이·에임드바이오)', () => {
    expect(parseOfferingTerms(doc(`${table} 당사는 코스닥시장 상장요건 중 기술성장특례를 적용한 기술성장기업으로서, 전문평가기관 2개 기관`)).track).toBe('tech');
    expect(parseOfferingTerms(doc('당사는 코스닥시장 상장요건 중 기술성장기업에 대한 특례를 적용한 혁신기술기업으로서')).track).toBe('tech');
  });
  it('a real 성장성 추천 company still reads as 성장성 추천', () =>
    expect(parseOfferingTerms(doc('당사는 상장주선인의 성장성 추천을 받아 기술성장기업으로 상장을 추진합니다')).track).toBe('growth'));
  it('regulation quotes in an ordinary filing stay 일반 (달바글로벌)', () =>
    expect(parseOfferingTerms(doc('4. 한국거래소의 「코스닥시장 상장규정」제2조제31항제2호에 따른 기술성장기업의 상장을 위하여 주식을 인수하는 경우 타. 특례상장기업의 사후정보 당사는 증권신고서 제출일 현재 해당사항 없습니다.')).track).toBe('general'));
});

describe('valuation summary (공모가 산정 요약표)', () => {
  const read = (f: string) => parseOfferingTerms(readFileSync(`tests/fixtures/dart/${f}`, 'utf-8')).valuation;
  it('reads method, basis, peer multiple, value per share and discount range', () => {
    expect(read('demand-hanaaero-20261109000163.xml')).toEqual({
      model: 'EV/EBITDA', basis: '실적치 2026년 반기 LTM EBITDA', multiple: 17.89, perShare: 6950, discount: [17.99, 32.37] });
    expect(read('demand-20260119000297.xml')).toEqual({
      model: 'EV/EBITDA', basis: '실적치 (2025년 3분기 연환산 기준 EBITDA)', multiple: 30.32, perShare: 13285, discount: [24.73, 36.02] });
  });
  it('reads multiples written after the number and peers named 비교회사·비교대상회사 (real 2026 filings)', () => {
    const v = (f: string) => parseOfferingTerms(readFileSync(`tests/fixtures/dart/valuation-${f}.txt`, 'utf-8')).valuation;
    expect(v('alrobot')).toMatchObject({ model: 'PER', multiple: 37.17, perShare: 23076, discount: [23.73, 31.96] });
    expect(v('brils')).toMatchObject({ model: 'PSR', multiple: 12.31, perShare: 27837, discount: [29.95, 40.73] });
    expect(v('bigwave')).toMatchObject({ model: 'PSR', multiple: 11.15, perShare: 22526, discount: [20.11, 33.42] });
    expect(v('interx')).toMatchObject({ model: 'PER', multiple: 18.99, perShare: 16339, discount: [20.44, 38.8] });
    expect(v('destin')).toMatchObject({ model: 'PER(주가수익비율)', multiple: 19.92, perShare: 13742, discount: [19.95, 41.78] });
  });
  it('reads multiples with no unit or with x (2024 summary tables)', () => {
    const v = (f: string) => parseOfferingTerms(readFileSync(`tests/fixtures/dart/valuation-${f}.txt`, 'utf-8')).valuation;
    expect(v('e8')).toMatchObject({ model: 'PER', multiple: 27.39, perShare: 24431, discount: [24.28, 40.65] });
    expect(v('nobrand')).toMatchObject({ model: 'PBR', multiple: 1.31, perShare: 12858, discount: [14.45, 32.34] });
  });
  it('reads filings from before the summary table (2021–2023)', () => {
    const v = (f: string) => parseOfferingTerms(readFileSync(`tests/fixtures/dart/old-${f}.txt`, 'utf-8')).valuation;
    expect(v('wider')).toEqual({ model: 'PER', perShare: 17270, discount: [13.14, 30.51] });
    expect(v('curacle')).toEqual({ model: 'PER', multiple: 28.85, perShare: 33990, discount: [26.45, 41.16] });   // '유사회사 평균 PER(배) (E) 28.85'
    expect(v('gaonchips')).toEqual({ model: 'PER', perShare: 19379, discount: [32.9, 43.2] });
    expect(v('fadu')).toEqual({ model: 'PER', multiple: 22.51, perShare: 40912, discount: [24.2, 36.5] });       // '적용 PER (H) 22.51 배'
    expect(v('gi')).toBeUndefined();                                                                              // 방법 이름이 없는 문서
  });
  it('no summary table → nothing', () => {
    expect(read('demand-20261211000512.xml')).toBeUndefined();
  });
});

describe('valuation multiple wording (2025 filings)', () => {
  const v = (f: string) => parseOfferingTerms(readFileSync(`tests/fixtures/dart/valuation-${f}.txt`, 'utf-8')).valuation;
  it("reads '유사기업의 PER 25.98배'", () => {
    expect(v('aromatica')).toMatchObject({ model: 'PER', multiple: 25.98, perShare: 9994, discount: [19.95, 39.96] });
  });
  it("reads '유사기업 EV/EBITDA 배 19.87.' with a stray period", () => {
    expect(v('pinkfong')).toMatchObject({ model: 'EV/EBITDA', multiple: 19.87, perShare: 44864 });
  });
});

import { fillValuation } from '../../collector/sources/dart-terms';

describe('fillValuation (정정 문서에 요약표가 없을 때 처음 신고서로 채움)', () => {
  it('fills the missing multiple and per-share value from the first filing when the method matches', () => {
    expect(fillValuation({ model: 'PER', perShare: 18579, discount: [19.27, 35.41] }, { model: 'PER', basis: '추정치', multiple: 27.49, perShare: 19446, discount: [22.86, 38.29] }))
      .toEqual({ model: 'PER', basis: '추정치', multiple: 27.49, perShare: 18579, discount: [19.27, 35.41] });
  });
  it('uses the first filing when the later one has nothing', () => {
    expect(fillValuation(undefined, { model: 'PER', multiple: 13.6 })).toEqual({ model: 'PER', multiple: 13.6 });
  });
  it('does not mix methods', () => {
    expect(fillValuation({ model: 'EV/EBITDA', perShare: 1 }, { model: 'PER', multiple: 20 })).toEqual({ model: 'EV/EBITDA', perShare: 1 });
  });
});

describe('배수 빈칸 원문 대조 (2026-12)', () => {
  const v = (t: string) => parseOfferingTerms(`<P>${t}</P>`).valuation;
  it('summary table with 평균 split by a space (엠앤씨솔루션)', () => {
    const t = '공모가 산정 요약표 】 평가방법 상대가치법 평가모형 EV/EBITDA 적용 재무수치 추정치 (2024년 3분기 누적 EBITDA) 적용산식 {EBITDA(①) × 비교기업 평균 EV/EBITDA(②) - 순차입금(③)} ÷ 주식수(④) 적용근거 구분 단위 수치 참고사항 ① EBITDA 백만원 39,811 ② 비교기업 평 균 EV/EBITDA 배 24.0 IV. 인수인의 의견 ③ 순차입금 백만원 -135,118 주당 평가가액((① × ② + ③) ÷④) 원 115,412 ⑤ 주당 평가가액에 대한 할인율 % 19.16% ~ 30.68%';
    expect(v(t)?.multiple).toBe(24);
  });
  it('old format with 거래배수 and x (일진하이솔루스)', () => {
    const t = '적용여부 O X O 적용 EV/EBITDA 거래배수 42.0x (자료) Quantiwise 상기 EV/EBITDA Valuation 결과를 적용한 일진하이솔루스㈜의 희망 공모가액은 아래와 같습니다. 주당 평가가액 48,404원 평가액 대비 할인율 37.40% ~ 22.94%';
    expect(v(t)).toMatchObject({ model: 'EV/EBITDA', multiple: 42, perShare: 48404 });
  });
  it('old format written as a sentence (이노시뮬레이션)', () => {
    const t = '현가 6,226백만원에 유사회사의 2022년 당기순이익 평균 PER 27.54배, 적용 주식수 8,015,826주를 적용하여 주당 21,390원으로 산정하였습니다. 대표주관회사인 하나증권㈜는 주당 평가가액은 21,390원으로 산정하였으며, 평가가액 대비 39.22% ~ 29.87% 할인한 13,000원 ~ 15,000원을 공모희망가액으로 제시하였으며';
    expect(v(t)).toMatchObject({ model: 'PER', multiple: 27.54, perShare: 21390, discount: [29.87, 39.22] });   // 할인율은 낮은 값부터 저장
  });
});
