import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseDartDemandResult, parsePriceBand, parseDartList, parseDartEstk } from '../../collector/sources/dart';

const fx = (f: string) => readFileSync(`tests/fixtures/dart/${f}`, 'utf-8');

describe('parseDartDemandResult', () => {
  const r = parseDartDemandResult(fx('demand-20261211000512.xml'));
  it('institutional competition is the total column of the 경쟁률 row', () =>
    expect(r.institutionalCompetition).toBe(879.92));
  it('lock-up ratio uses the grand-total column of the split lock-up table', () =>
    // 표가 국내 기관 / 외국 기관·합계 두 개로 나뉨. 합계 열: 확약 10,814,000+2,000+5,082,100 = 15,898,100, 전체 1,484,868,900
    expect(r.lockupRatio).toBeCloseTo(15_898_100 / 1_484_868_900, 9));
  it('document without the result section → nothing', () =>
    expect(parseDartDemandResult('<DOCUMENT><P>수요예측 결과를 반영하여 결정할 예정</P></DOCUMENT>')).toEqual({}));
});

describe('bid price distribution (수요예측 신청가격 분포)', () => {
  it('counts bids by price against the band, from the 합계 건수 column', () =>
    // 상단초과 24, 상단 1,854, 밴드 내 (중간값 1 + 하위 25~50% 5), 하단 52, 하단미만 10. 가격미제시 16은 뺀다
    expect(parseDartDemandResult(fx('demand-20261211000512.xml')).bids).toEqual({ above: 24, top: 1854, within: 6, bottom: 52, below: 10 }));
  it('2026-01 layout with spaces in labels', () =>
    expect(parseDartDemandResult(fx('demand-20260119000297.xml')).bids).toEqual({ above: 55, top: 2238, within: 0, bottom: 0, below: 0 }));
  it('합계 칸이 비어 있는 줄은 투자자별 건수를 더한다 (하나에어로)', () =>
    expect(parseDartDemandResult(fx('demand-hanaaero-20261109000163.xml')).bids).toEqual({ above: 21, top: 2109, within: 1, bottom: 4, below: 0 }));
});

describe('parseDartDemandResult on a 2016 prospectus', () => {
  // 2016년 무렵: 경쟁률이 '단순경쟁률' 열에 "531.1 : 1"로, 확약은 '총 건수 대비율' 줄에 실린다
  const r = parseDartDemandResult(fx('prospectus-2016-20160129000151.xml'));
  it('institutional competition comes from the 단순경쟁률 column', () =>
    expect(r.institutionalCompetition).toBe(531.1));
  it('lock-up ratio comes from the 총 건수 대비율 row, 신청수량 column', () =>
    expect(r.lockupRatio).toBeCloseTo(0.306, 9));
  it('2017-style lock-up table: 1 − 미확약 / 총합계', () => {
    const tr = (a: string, b: string) => `<TR><TD>${a}</TD><TD>${b}</TD><TD>-</TD></TR>`;
    const xml = '<DOCUMENT><P>(14) 수요예측 결과</P><P>(다) 의무보유 확약 기관수</P><TABLE>'
      + tr('구 분', '신청수량(주)') + tr('15일', '14,078,000') + tr('1개월', '15,318,000') + tr('3개월', '17,196,000')
      + tr('미확약', '367,924,523') + tr('총합계', '414,516,523') + tr('총 신청수량 대비 비율(%)', '11.24%') + '</TABLE></DOCUMENT>';
    expect(parseDartDemandResult(xml).lockupRatio).toBeCloseTo(1 - 367_924_523 / 414_516_523, 9);
  });
});

describe('parsePriceBand', () => {
  it('reads 희망공모가액 range', () =>
    expect(parsePriceBand('공모희망가액인 9,500원 ~ 11,500원 중 최저가액')).toEqual({ low: 9500, high: 11500 }));
  it.each(['주당 희망 공모가액 12,000 ~ 14,500원', '협의하여 제시한 공모희망가액(12,000원~14,500원) 중', '희망 공모가액 밴드인 12,000원 ～ 14,500원', '제시한 공모희망가 12,000원 ~ 14,500원중 최저가액'])('띄어쓰기, 괄호, 밴드, 빠진 원: %s', t => expect(parsePriceBand(t)).toEqual({ low: 12000, high: 14500 }));
  it('none → {}', () => expect(parsePriceBand('없음')).toEqual({}));
});

describe('parseDartList', () => {
  const rows = parseDartList(JSON.parse(fx('list-C001.json')));
  it('reads rows with dates', () => {
    expect(rows).toHaveLength(100);
    expect(rows[0]).toMatchObject({ corpCode: '00566418', name: '엠디에스코리아', rceptNo: '20261211000519',
      reportName: '[기재정정]투자설명서', filed: '2026-12-11', corpCls: 'E' });
  });
  it('status 013 (no data) → []', () => expect(parseDartList({ status: '013', message: '조회된 데이타가 없습니다.' })).toEqual([]));
  it('other error status throws without leaking anything', () =>
    expect(() => parseDartList({ status: '020', message: '요청 제한을 초과하였습니다.' })).toThrow('DART 020'));
});

describe('parseDartEstk', () => {
  it('offering details', () => expect(parseDartEstk(JSON.parse(fx('estkRs-sample.json')))).toEqual({
    shares: 2250000, underwriters: ['미래에셋증권'], priceAtFiling: 9500,
    faceValue: 500, paymentDate: '2026-12-17', allotmentNoticeDate: '2026-12-17',
    subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15',
    syndicate: [{ name: '미래에셋증권', role: '대표', shares: 2250000, amount: 21375000000, fee: 770568750 }], secondaryShares: 250000 }));
  it('several filings in the range → the latest one wins', () => {
    const j = JSON.parse(fx('estkRs-sample.json'));
    const old = JSON.parse(JSON.stringify(j.group[1].list[0])); old.rcept_no = '20261101000001'; old.fv = '100';
    j.group[1].list.unshift(old);
    expect(parseDartEstk(j).faceValue).toBe(500);
  });
});

import { parseDartIssuanceResult, decodeDartXml } from '../../collector/sources/dart';

describe('parseDartIssuanceResult', () => {
  it('retail competition = 일반투자자 청약수량 / 최초 배정수량', () =>
    expect(parseDartIssuanceResult(fx('issuance-20261204000207.xml')).retailCompetition)
      .toBeCloseTo(222_541_540 / 425_000, 6));
  it('2016 form with only 일반공모 (기관+일반 합산) → no retail figure', () => {
    const xml = decodeDartXml(readFileSync('tests/fixtures/dart/issuance-2016-euckr-20161114000500.xml'));
    expect(xml).toContain('청약 및 배정현황');
    expect(parseDartIssuanceResult(xml)).toEqual({});
  });
});

describe('decodeDartXml', () => {
  it('utf-8 stays utf-8', () => expect(decodeDartXml(new TextEncoder().encode('<A>한글</A>'))).toBe('<A>한글</A>'));
});

describe('parseDartIssuanceResult scope', () => {
  it('ignores 일반청약자 rows outside the 청약 및 배정현황 section', () =>
    expect(parseDartIssuanceResult('<DOCUMENT><SECTION-2><TITLE>배정 방법</TITLE><TABLE><TR><TD>일반청약자</TD><TD>11,500</TD><TD>1</TD><TD>2</TD><TD>11,500</TD></TR></TABLE></SECTION-2></DOCUMENT>')).toEqual({}));
});

import { groupDartFilings, parseDartCorpCodes, finalTerms } from '../../collector/sources/dart';

describe('groupDartFilings', () => {
  const groups = groupDartFilings(parseDartList(JSON.parse(fx('list-C001.json'))));
  it('keeps only unlisted (E) and KONEX (N) issuers', () =>
    expect(groups.every(g => ['E', 'N'].includes(g.corpCls))).toBe(true));
  it('picks the first plain filing and the latest final-terms filing', () => {
    const m = groups.find(g => g.corpCode === '00566418')!;
    expect(m.initial).toMatchObject({ rceptNo: expect.stringMatching(/^20261117/), filed: '2026-11-17' });
    expect(m.final?.rceptNo).toBe('20261211000512');
    expect(m.issuance).toBeUndefined();
  });
  it('marks withdrawn issuers', () => expect(groups.find(g => g.name === '마더스제약')?.withdrawn).toBe(true));
  it('a withdrawal whose first filing is outside the list makes no group (nothing to fetch)', () =>
    expect(groups.find(g => g.name === 'KTE')).toBeUndefined());
});

describe('groupDartFilings with KIND offerings', () => {
  const row = (corpCode: string, name: string, rceptNo: string, reportName: string, corpCls = 'K') =>
    ({ corpCode, name, rceptNo, reportName, corpCls, filed: `${rceptNo.slice(0, 4)}-${rceptNo.slice(4, 6)}-${rceptNo.slice(6, 8)}` });
  it('keeps a now-listed issuer whose filing matches a KIND offering', () => {
    const g = groupDartFilings([row('1', '가나다', '20180110000001', '증권신고서(지분증권)', 'K')],
      [{ name: '(주)가나다', registrationFiled: '2018-01-10' }]);
    expect(g.map(x => x.initial?.rceptNo)).toEqual(['20180110000001']);
  });
  it('an initial filing later relabelled [첨부추가] still starts a cycle', () => {
    const g = groupDartFilings([
      row('3', '다비오', '20260915000390', '[첨부추가]증권신고서(지분증권)', 'E'),
      row('3', '다비오', '20261120000001', '[기재정정]증권신고서(지분증권)', 'E'),
      row('3', '다비오', '20261201000001', '[발행조건확정]증권신고서(지분증권)', 'E'),
    ], [{ name: '다비오', registrationFiled: '2026-09-15' }]);
    expect(g.map(x => [x.initial?.rceptNo, x.final?.rceptNo])).toEqual([['20260915000390', '20261201000001']]);
  });
  it('KIND lists a correction date long after the first filing (빅웨이브로보틱스: 5.4 → KIND 7.1)', () => {
    const g = groupDartFilings([
      row('4', '빅웨이브로보틱스', '20260504000390', '[첨부추가]증권신고서(지분증권)'),
      row('4', '빅웨이브로보틱스', '20260701000455', '[기재정정]증권신고서(지분증권)'),
      row('4', '빅웨이브로보틱스', '20260914000379', '[발행조건확정]증권신고서(지분증권)'),
    ], [{ name: '빅웨이브로보틱스', registrationFiled: '2026-07-01' }]);
    expect(g.map(x => [x.initial?.rceptNo, x.final?.rceptNo])).toEqual([['20260504000390', '20260914000379']]);
  });
  it('foreign issuers file for depositary receipts (인제니아테라퓨틱스, 증권예탁증권)', () => {
    const g = groupDartFilings([
      row('5', '인제니아테라퓨틱스', '20260610000622', '증권신고서(증권예탁증권)'),
      row('5', '인제니아테라퓨틱스', '20260728000400', '[발행조건확정]증권신고서(증권예탁증권)'),
      row('5', '인제니아테라퓨틱스', '20260804000371', '증권발행실적보고서'),
    ], [{ name: '인제니아테라퓨틱스', registrationFiled: '2026-06-10' }]);
    expect(g.map(x => [x.initial?.rceptNo, x.final?.rceptNo, x.issuance?.rceptNo])).toEqual([['20260610000622', '20260728000400', '20260804000371']]);
  });
  it('a KIND date after the final terms is not this offering', () => {
    const g = groupDartFilings([
      row('6', '가나다', '20260104000001', '증권신고서(지분증권)'),
      row('6', '가나다', '20260201000001', '[발행조건확정]증권신고서(지분증권)'),
    ], [{ name: '가나다', registrationFiled: '2026-05-01' }]);
    expect(g).toEqual([]);
  });
  it('drops an issuer with no KIND offering near the filing', () => {
    const g = groupDartFilings([row('2', '라마바', '20200110000001', '증권신고서(지분증권)', 'E')],
      [{ name: '가나다', registrationFiled: '2020-01-10' }]);
    expect(g).toEqual([]);
  });
  it('a later rights offering does not replace the IPO final terms', () => {
    const g = groupDartFilings([
      row('1', '가나다', '20180110000001', '증권신고서(지분증권)'),
      row('1', '가나다', '20180201000001', '[발행조건확정]증권신고서(지분증권)'),
      row('1', '가나다', '20210301000001', '증권신고서(지분증권)'),
      row('1', '가나다', '20210401000001', '[발행조건확정]증권신고서(지분증권)'),
    ], [{ name: '가나다', registrationFiled: '2018-01-10' }]);
    expect(g).toHaveLength(1);
    expect(g[0].final?.rceptNo).toBe('20180201000001');
  });
  it('keeps the prospectus filed with the final terms (old final-terms files are gone from DART)', () => {
    const g = groupDartFilings([
      row('1', '가나다', '20160105000001', '증권신고서(지분증권)'),
      row('1', '가나다', '20160127000001', '투자설명서'),
      row('1', '가나다', '20160129000145', '[발행조건확정]증권신고서(지분증권)'),
      row('1', '가나다', '20160129000151', '[기재정정]투자설명서'),
    ], [{ name: '가나다', registrationFiled: '2016-01-05' }]);
    expect(g[0].prospectus?.rceptNo).toBe('20160129000151');
  });
  it('a second IPO attempt after a withdrawal is its own group', () => {
    const g = groupDartFilings([
      row('1', '가나다', '20180110000001', '증권신고서(지분증권)', 'E'),
      row('1', '가나다', '20180301000001', '철회신고서', 'E'),
      row('1', '가나다', '20190601000001', '증권신고서(지분증권)', 'K'),
    ], [{ name: '가나다', registrationFiled: '2018-01-10' }, { name: '가나다', registrationFiled: '2019-06-01' }]);
    expect(g.map(x => [x.initial?.rceptNo, x.withdrawn])).toEqual([['20180110000001', true], ['20190601000001', false]]);
  });
});

describe('parseDartDemandResult on real filings that used to read nothing', () => {
  const read = (no: string) => parseDartDemandResult(readFileSync(`tests/fixtures/dart/demand-${no}.xml`, 'utf-8'));
  it('뷰노 2021: "1457.21 : 1" with spaces', () => expect(read('20210215001076').institutionalCompetition).toBe(1457.21));
  it('에코프로비엠 2019 투자설명서', () => expect(read('20190220000799').institutionalCompetition).toBeGreaterThan(1));
  it('덕양에너젠 2026: competition as well as lock-up', () => {
    const r = read('20260119000297');
    expect(r.institutionalCompetition).toBeGreaterThan(1);
    expect(r.lockupRatio).toBeCloseTo(0.1438, 3);
  });
});

describe('DART corp codes and renamed companies', () => {
  it('maps stock codes to DART corp codes', () => {
    const xml = '<result><list><corp_code>00126380</corp_code><corp_name>삼성전자</corp_name><stock_code>005930</stock_code></list>'
      + '<list><corp_code>01234567</corp_code><corp_name>비상장</corp_name><stock_code> </stock_code></list></result>';
    expect(parseDartCorpCodes(xml)).toEqual({ '005930': '00126380' });
  });
  it('matches a filing by corp code when the company has since been renamed, and keeps the KIND name', () => {
    const row = (no: string, report: string) => ({ corpCode: '00999999', name: '지씨셀', corpCls: 'K', rceptNo: no, reportName: report, filed: `${no.slice(0, 4)}-${no.slice(4, 6)}-${no.slice(6, 8)}` });
    const g = groupDartFilings([row('20160510000001', '증권신고서(지분증권)'), row('20160610000002', '[발행조건확정]증권신고서(지분증권)')],
      [{ name: '녹십자랩셀', registrationFiled: '2016-05-09', corpCode: '00999999' }]);
    expect(g).toHaveLength(1);
    expect(g[0].name).toBe('녹십자랩셀');
    expect(g[0].final?.rceptNo).toBe('20160610000002');
  });
  it('with no final-terms filing, a prospectus filed after the first filing carries the final terms (피지티)', () => {
    const row = (no: string, report: string) => ({ corpCode: '01013612', name: '피지티', corpCls: 'E', rceptNo: no, reportName: report, filed: `${no.slice(0, 4)}-${no.slice(4, 6)}-${no.slice(6, 8)}` });
    const [g] = groupDartFilings([row('20261120000538', '증권신고서(지분증권)'), row('20261207000174', '[기재정정]증권신고서(지분증권)'), row('20261214000035', '투자설명서')]);
    expect(finalTerms(g)?.rceptNo).toBe('20261214000035');
    const [h] = groupDartFilings([row('20261120000538', '증권신고서(지분증권)'), row('20261211000001', '[발행조건확정]증권신고서(지분증권)'), row('20261214000035', '투자설명서')]);
    expect(finalTerms(h)?.rceptNo).toBe('20261211000001');
  });
});


describe('final offer price in the final-terms document', () => {
  it('reads 확정공모가액 (last mention, after any 정정 전 table)', () => {
    expect(parseDartDemandResult(fx('demand-hanaaero-20261109000163.xml')).finalPrice).toBe(5700);
    expect(parseDartDemandResult(fx('demand-20260119000297.xml')).finalPrice).toBe(10000);
    expect(parseDartDemandResult(fx('demand-20261211000512.xml')).finalPrice).toBeUndefined();
  });
});


import { correctedBody, parseDemandDates } from '../../collector/sources/dart';

describe('정정 문서 (정정 전·후 표가 앞에 있음)', () => {
  // 피지티 2026.12.16 [기재정정]투자설명서 모양: 정정표의 정정 전 값이 먼저 나온다
  const doc = '<P>정정 전 희망공모가액인 18,000원 ~ 20,000원 수요예측 일시 2026년 12월 08일(화) ~ 2026년 12월 14일(월)</P>'
    + '<P>정정 후 희망공모가액인 15,000원 ~ 18,000원 수요예측 일시 2027년 01월 15일(금) ~ 2027년 01월 21일(목)</P>'
    + '<P>【 대표이사 등의 확인 】</P><P>희망공모가액인 15,000원 ~ 18,000원 중 최저가액</P>'
    + '<P>수요예측 일시 2027년 01월 15일(금) ~ 2027년 01월 21일(목) 공모가액 확정공고 2027년 01월 25일(월)</P>';
  it('reads the corrected body, not the 정정 전 column', () => {
    const t = correctedBody(doc).replace(/<[^>]+>/g, ' ');
    expect(parsePriceBand(t)).toEqual({ low: 15000, high: 18000 });
    expect(parseDemandDates(t)).toEqual({ start: '2027-01-15', end: '2027-01-21' });
  });
  it('a document without a correction table is read whole', () => {
    const plainDoc = '<P>희망공모가액인 9,500원 ~ 11,500원</P><P>【 대표이사 등의 확인 】</P>';
    expect(correctedBody(plainDoc)).toBe(plainDoc);
  });
});

import { parsePostponement } from '../../collector/sources/dart';

describe('일정 연기 (정정표의 정정 전 일정이 더 이름)', () => {
  const doc = '<P>정정 전 희망공모가액인 18,000원 ~ 20,000원 수요예측 일시 2026년 12월 08일(화) ~ 2026년 12월 14일(월) 청약기일 납입기일 2026년 12월 17일(목) ~ 2026년 12월 18일(금)</P>'
    + '<P>정정 후 희망공모가액인 15,000원 ~ 18,000원 수요예측 일시 2027년 01월 15일(금) ~ 2027년 01월 21일(목) 청약기일 납입기일 2027년 01월 26일(화) ~ 2027년 01월 27일(수)</P>'
    + '<P>【 대표이사 등의 확인 】</P><P>희망공모가액인 15,000원 ~ 18,000원 중 최저가액</P>'
    + '<P>수요예측 일시 2027년 01월 15일(금) ~ 2027년 01월 21일(목)</P><P>청약기일 납입기일 2027년 01월 26일(화) ~ 2027년 01월 27일(수)</P>';
  it('returns the earlier schedule and band', () => {
    expect(parsePostponement(doc)).toEqual({ demandForecastStart: '2026-12-08', subscriptionStart: '2026-12-17', priceBandLow: 18000, priceBandHigh: 20000 });
  });
  it('no correction table, or the schedule did not move later → nothing', () => {
    expect(parsePostponement('<P>수요예측 일시 2027년 01월 15일 ~ 2027년 01월 21일</P><P>【 대표이사 등의 확인 】</P>')).toBeUndefined();
    const sameDates = doc.replace('2026년 12월 08일(화) ~ 2026년 12월 14일(월)', '2027년 01월 15일(금) ~ 2027년 01월 21일(목)');
    expect(parsePostponement(sameDates)).toBeUndefined();
  });
});

import { termsDocument } from '../../collector/sources/dart';
describe('termsDocument (밴드·밸류를 읽을 문서)', () => {
  const row = (rceptNo: string, reportName: string) =>
    ({ corpCode: '1', name: '가나다', rceptNo, reportName, filed: `${rceptNo.slice(0, 4)}-${rceptNo.slice(4, 6)}-${rceptNo.slice(6, 8)}`, corpCls: 'E' });
  it('reads the latest amended filing before the final terms are filed', () => {
    const [g] = groupDartFilings([row('20261019000343', '증권신고서(지분증권)'),
      row('20261111000341', '[기재정정]증권신고서(지분증권)'), row('20261216000154', '[기재정정]증권신고서(지분증권)'),
      row('20261217000001', '[첨부정정]증권신고서(지분증권)')]);
    expect(termsDocument(g)!.rceptNo).toBe('20261216000154');
  });
  it('reads the final terms once they are filed', () => {
    const [g] = groupDartFilings([row('20261007000505', '증권신고서(지분증권)'),
      row('20261120000001', '[기재정정]증권신고서(지분증권)'), row('20261211000401', '[발행조건확정]증권신고서(지분증권)')]);
    expect(termsDocument(g)!.rceptNo).toBe('20261211000401');
  });
  it('reads the first filing when nothing was amended', () => {
    const [g] = groupDartFilings([row('20261008000649', '증권신고서(지분증권)')]);
    expect(termsDocument(g)!.rceptNo).toBe('20261008000649');
  });
});

describe('확약 표가 국내·외국으로 나뉘고 외국 표에 줄 이름이 없을 때', () => {
  it('reads the 외국 기관 + 합계 table by the 국내 table’s row order (바로팜 2026)', () => {
    const xml = readFileSync('tests/fixtures/dart/lockup-split-20261030000396.xml', 'utf8');
    // 15일 확약: 국내 5,000 + 외국 66,000 = 합계 71,000 / 전체 203,394,000
    expect(parseDartDemandResult(xml).lockupRatio).toBeCloseTo(71_000 / 203_394_000, 9);
  });
});

describe('수요예측 표의 여러 모양', () => {
  const tbl = (title: string, rows: string[]) => `<DOCUMENT><P>${title}</P><TABLE>${rows.map(r => `<TR>${r.split('|').map(c => `<TD>${c}</TD>`).join('')}</TR>`).join('')}</TABLE></DOCUMENT>`;
  const lock = (title: string, ...rows: string[]) => parseDartDemandResult(tbl(title, rows)).lockupRatio;
  it('reads the competition rate when the row name carries a footnote', () => {
    for (const n of ['경쟁률(주2)', '경쟁률 (주2)', '경쟁률주2)', '경쟁률*2', '경쟁률'])
      expect(parseDartDemandResult(tbl('(가) 수요예측 참여 내역', ['구분|운용사|합계', '건수|10|2,252', '수량|1|1,502,187,765', `${n}|37.69|1,294.99`])).institutionalCompetition).toBe(1294.99);
  });
  it('reads 계 as the total row, numbered row names, and bare periods', () => {
    expect(lock('(다) 의무보유확약기간별 수요예측 참여내역', '구분|외국 기관투자자|합계', '건수|수량|신청가격|건수|수량|신청가격', '3개월 확약|1|100|8,000|2|200|8,000', '미확약|1|100|8,000|8|800|8,000', '계|2|200|8,000|10|1,000|8,000')).toBeCloseTo(0.2);
    expect(lock('(다) 의무보유확약기간별 수요예측 참여내역', '구분|외국 기관투자자|합계', '건수|수량|신청가격|건수|수량|신청가격', '1. 미확약|1|100|8,000|7|700|8,000', '2. 15일 확약|1|100|8,000|3|300|8,000', '합계|2|200|8,000|10|1,000|8,000')).toBeCloseTo(0.3);
    expect(lock('(다) 의무보유 확약기간별 수요예측 참여 내역', '확약기간|운용사|합계', '6개월|3|100|43|150', '2주|3|50|14|50', '미확약|304|400|10|800', '합 계|310|550|67|1,000')).toBeCloseTo(0.2);
  });
  it('reads count and quantity pairs, also when the section is titled 신청내역 or 기관수 및 신청수량', () => {
    expect(lock('(다) 의무보유확약 신청내역', '구 분|운용사|합 계', '6개월 확약|29|65|42|100', '미확약|484|800|50|900', '합 계|513|865|92|1,000')).toBeCloseTo(0.1);
    expect(lock('(다) 의무보유 확약 기관수 및 신청수량', '구 분|운용사|합 계', '15일확약|-|-|-|-', '미확약|484|800|50|900', '계|484|800|50|900')).toBe(0);
  });
  it('uses the printed share of quantity when the table lists only committed bids', () => {
    expect(lock('(다) 의무보유확약 신청내역', '구분|신청수량(주)', '6개월 확약|100,000', '15일 확약|32,487,000', '합계|68,359,000', '총 수량 대비 비율|6.82%')).toBeCloseTo(0.0682);
    expect(lock('(다) 의무보유 확약 기관수 및 신청수량', '구분|참여건수(주)|신청수량(주)|비고', '6개월 확약|28|107|-', '1개월 확약|156|548|-', '합계|259|932|-', '총 신청수량 대비 비율(%)|20.41%|20.79%|-')).toBeCloseTo(0.2079);
  });
  it('leaves the ratio blank when nothing says how much was not committed', () => {
    expect(lock('(다) 의무보유확약 신청내역', '구분|신청수량(주)', '6개월 확약|100', '3개월 확약|100', '합계|200')).toBeUndefined();
  });
});

import { refreshEstk, keepRead, estkUntil } from '../../collector/sources/dart';
describe('상장 뒤 유상증자 신고서를 공모 신고서로 잘못 읽지 않는다', () => {
  const row = (rceptNo: string, reportName: string) => ({ corpCode: '1', name: '가나다', rceptNo, reportName, filed: `${rceptNo.slice(0, 4)}-${rceptNo.slice(4, 6)}-${rceptNo.slice(6, 8)}`, corpCls: 'K' });
  it('a rights issue filed after the issuance report starts its own group, even within a year', () => {
    const g = groupDartFilings([row('20221229000001', '증권신고서(지분증권)'), row('20230131000001', '[발행조건확정]증권신고서(지분증권)'), row('20230208000001', '증권발행실적보고서'),
      row('20230512000001', '증권신고서(지분증권)'), row('20230615000001', '[발행조건확정]증권신고서(지분증권)'), row('20230623000001', '증권발행실적보고서')], [{ name: '가나다', registrationFiled: '2022-12-29' }]);
    expect(g).toHaveLength(1);
    expect([g[0].final?.rceptNo, g[0].issuance?.rceptNo]).toEqual(['20230131000001', '20230208000001']);
    expect(estkUntil(g[0], '2026-12-22')).toBe('2023-02-08');
  });
  it('without an issuance report the window ends a year after the first filing, never past today', () => {
    const [g] = groupDartFilings([row('20180426000347', '증권신고서(지분증권)')], [{ name: '가나다', registrationFiled: '2018-04-26' }]);
    expect(estkUntil(g, '2026-12-22')).toBe('2019-04-26'); expect(estkUntil(g, '2018-06-01')).toBe('2018-06-01');
  });
  it('ignores filings received after the window', () => {
    const j = JSON.parse(fx('estkRs-sample.json')); const day = String(j.group[1].list[0].rcept_no).slice(0, 8);
    const late = JSON.parse(JSON.stringify(j.group[1].list[0])); late.rcept_no = '20991101000001'; late.fv = '100'; j.group[1].list.push(late);
    expect(parseDartEstk(j, `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`).faceValue).toBe(500);
  });
  it('refreshing replaces every field that came from the wrong filing and keeps what the document said', () => {
    const o = { corpCode: '1', name: '가나다', rceptNo: '1', registrationFiled: '2018-04-26', priceBandLow: 6220, shares: 5600000, underwriters: ['한양증권'], syndicate: [{ name: '한양증권' }], secondaryShares: 5, subscriptionStart: '2022-09-05', refundDate: '2018-06-01' };
    expect(refreshEstk(o, { shares: 4500000, underwriters: ['하나금융투자'], priceAtFiling: 2000, subscriptionStart: '2018-05-29' }))
      .toMatchObject({ priceBandLow: 2000, shares: 4500000, underwriters: ['하나금융투자'], subscriptionStart: '2018-05-29', refundDate: '2018-06-01' });
    expect(refreshEstk(o, { underwriters: [] })).not.toHaveProperty('syndicate');
    expect(refreshEstk({ ...o, priceBandLow: 5000, priceBandHigh: 6000 }, { underwriters: [], priceAtFiling: 6500 }).priceBandLow).toBe(5000);
  });
  it('a re-read that finds less keeps the price band and other values read before', () => {
    const base = { corpCode: '1', name: '가나다', rceptNo: '1', registrationFiled: '2016-03-29', underwriters: [] };
    expect(keepRead({ ...base, priceBandLow: 12300, priceBandHigh: 15100, track: 'general' as const }, { ...base, priceBandLow: 18000 })).toMatchObject({ priceBandLow: 12300, priceBandHigh: 15100, track: 'general' });
    expect(keepRead({ ...base, priceBandLow: 1136000, priceBandHigh: 136000 }, { ...base, priceBandLow: 113000, priceBandHigh: 136000 }).priceBandLow).toBe(113000);
  });
});

describe('KIND 공모기업 목록에 없는 새 신고서 (심사 명단으로 찾음)', () => {
  const row = (rceptNo: string, name: string, reportName: string, corpCls = 'E', corpCode = '01403198') => ({ corpCode, name, rceptNo, reportName, filed: `${rceptNo.slice(0, 4)}-${rceptNo.slice(4, 6)}-${rceptNo.slice(6, 8)}`, corpCls });
  const rows = [row('20261016000426', '제이앤티지', '증권신고서(지분증권)'), row('20261111000314', '제이앤티지', '철회신고서'), row('20261215000498', '제이앤티지', '[첨부추가]증권신고서(지분증권)')];
  const review = [{ name: '㈜제이앤티지', filed: '2026-06-11' }];
  it('takes the filing made after the pre-review request, skipping one that was withdrawn', () => {
    expect(groupDartFilings(rows, [])).toEqual([]);
    expect(groupDartFilings(rows, [], review).map(g => g.initial!.rceptNo)).toEqual(['20261215000498']);
    expect(groupDartFilings(rows.slice(0, 2), [], review)).toEqual([]);
  });
  it('leaves out filings before the request, listed companies of the same name, and never lists one offering twice', () => {
    expect(groupDartFilings(rows, [], [{ name: '제이앤티지', filed: '2026-12-20' }])).toEqual([]);
    expect(groupDartFilings(rows.map(r => ({ ...r, corpCls: 'K' })), [], review)).toEqual([]);
    expect(groupDartFilings(rows, [{ name: '제이앤티지', registrationFiled: '2026-12-15' }], review)).toHaveLength(1);
  });
  it('keeps one already collected after the company is listed (its class changes), but not a later rights issue', () => {
    const k = [...rows, row('20270120000001', '제이앤티지', '증권발행실적보고서'), row('20270801000001', '제이앤티지', '증권신고서(지분증권)')].map(r => ({ ...r, corpCls: 'K' }));
    expect(groupDartFilings(k, [], review, new Set(['20261215000498'])).map(g => g.initial!.rceptNo)).toEqual(['20261215000498']);
  });
});

it('희망가 사이에 공백 기호가 끼어 있어도 상단까지 읽는다 (진코스텍, 듀켐바이오: 하단만 남았던 곳)', () => {
  expect(parsePriceBand('주당 희망공모가액&nbsp;19,500원&nbsp;~&nbsp;23,500원')).toEqual({ low: 19500, high: 23500 });
});
