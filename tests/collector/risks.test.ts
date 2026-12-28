import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { keepFuller, riskSectionLines, riskHeadings } from '../../collector/sources/risks';
import { correctedBody } from '../../collector/sources/dart';

const lines = (n: string) => readFileSync(`tests/fixtures/risks/${n}.txt`, 'utf-8').split('\n');

describe('riskHeadings from the 투자위험요소 section', () => {
  it('splits business, company and other risks and keeps clean titles', () => {
    const r = riskHeadings(lines('pgt'));
    expect(r.b[0]).toBe('국내외 경기 변동에 따른 불확실성 관련 위험');
    expect(r.b).toContain('이차전지 사업 매출처 편중 관련 위험');   // 본문이 같은 줄에 붙어 있어도 제목만
    expect(r.b).toHaveLength(14);
    expect(r.c).toContain('기술성장특례 적용 기업에 따른 이익 미실현 관련 위험');
    expect(r.e).toContain('주식의 대규모 발행 또는 매각 관련 위험 (Overhang Issue)');
  });
  it('drops legal clause lists that also start with 가. 나.', () => {
    const r = riskHeadings(lines('pgt'));
    expect([...r.b, ...r.c, ...r.e].some(h => /^(주권|대통령령)/.test(h))).toBe(false);
  });
  it('reads headings written inside table cells too', () => {
    const r = riskHeadings(lines('est'));
    expect(r.b[0]).toBe('국내외 경기불확실성에 따른 위험');
    expect(r.c).toContain('특정 거래처 매출 편중에 따른 위험');
    expect(riskHeadings(lines('istie')).c).toContain('사업계획에 근거한 추정손익 미달성 위험');
  });
});

describe('riskSectionLines', () => {
  it('cuts the 투자위험요소 part out of the filing as lines', () => {
    const xml = '<TITLE>II. 증권의 주요 권리내용</TITLE><P>앞</P><TITLE ATOC="Y">III. 투자위험요소</TITLE><TITLE>1. 사업위험</TITLE><TABLE><TR><TD>가. 경기 변동에 따른 위험</TD></TR></TABLE><P>본문&cr;이어짐</P><TITLE>IV. 인수인의 의견(분석기관의 평가의견)</TITLE><P>뒤</P>';
    expect(riskSectionLines(xml)).toEqual(['III. 투자위험요소', '1. 사업위험', '가. 경기 변동에 따른 위험', '본문 이어짐']);
  });
  it('returns nothing when there is no risk section', () => {
    expect(riskSectionLines('<P>정정 내용만</P>')).toEqual([]);
  });
});

import { updateRisks, RISKS_V } from '../../collector/sources/risks';
import { rec } from '../helpers/record';
describe('updateRisks', () => {
  const rs = [
    rec({ id: 'old', corpCode: 'c1', dates: { listing: '2024-01-01' } }),
    rec({ id: 'new', corpCode: 'c2', dates: { listing: '2026-11-01' } }),
    rec({ id: 'done', corpCode: 'c3', dates: { listing: '2026-10-01' } }),
  ];
  const head = { b: ['경기 변동 위험'], c: [], e: [] };
  it('fills companies without headings, newest first, counting only new downloads against the limit', async () => {
    const asked: string[] = [];
    const out = await updateRisks(rs, { v: RISKS_V, byId: { done: head } }, c => `r-${c}`,
      async n => { asked.push(n); return head; }, 1, new Map([['r-c1', head]]));
    expect(asked).toEqual(['r-c2']);   // c1은 이미 받은 문서에서 뽑아 둠, c3는 있음
    expect(Object.keys(out.byId).sort()).toEqual(['done', 'new', 'old']);
  });
  it('marks a filing without the section so it is not fetched again', async () => {
    const out = await updateRisks([rs[1]], { v: RISKS_V, byId: {} }, c => `r-${c}`, async () => null, 5);
    expect(out.byId.new).toEqual({ none: true });
  });
  it('a new rule version reads again the companies whose track came from body text, and keeps the rest', async () => {
    const asked: string[] = [];
    const prev = { v: RISKS_V - 1, byId: { old: { ...head, k: 'tech' as const }, done: head } };
    await updateRisks([rs[0], rs[2]], prev, c => `r-${c}`, async n => { asked.push(n); return head; }, 5);
    expect(asked).toEqual(['r-c1']);
  });
});

describe('옛 신고서 (로마 숫자 한 글자 Ⅲ)', () => {
  it('finds the risk section written as Ⅲ. 투자위험요소 and stops at Ⅳ', () => {
    const xml = `<TITLE>요약</TITLE><P>사업위험</P><P>가. 요약에 나온 위험</P>
<TITLE ATOC="Y">Ⅲ. 투자위험요소</TITLE><TITLE ATOC="Y">1. 사업위험</TITLE><P>가. 산업환경 변화에 따른 위험&cr;</P>
<TITLE ATOC="Y">2. 회사위험</TITLE><P>가. 지적재산권 분쟁 관련 위험&cr;</P>
<TITLE ATOC="Y">3. 기타위험</TITLE><P>가. 기술성장기업 상장특례 적용에 따른 위험</P>
<TITLE ATOC="Y">Ⅳ. 인수인의 의견(분석기관의 평가의견)</TITLE><P>가. 인수인 의견 위험</P>`;
    const h = riskHeadings(riskSectionLines(xml));
    expect(h.b).toEqual(['산업환경 변화에 따른 위험']);
    expect(h.c).toEqual(['지적재산권 분쟁 관련 위험']);
    expect(h.e).toEqual(['기술성장기업 상장특례 적용에 따른 위험']);
  });
});

describe('updateRisks after a rule change', () => {
  it('keeps titles already read and re-reads only the ones that came out empty', async () => {
    const rs = [rec({ id: 'a', corpCode: 'A' }), rec({ id: 'b', corpCode: 'B' })];
    const prev = { v: RISKS_V - 1, byId: { a: { b: ['기존 위험'], c: [], e: [] }, b: { none: true as const } } };
    const asked: string[] = [];
    const out = await updateRisks(rs, prev, c => `r${c}`, async n => { asked.push(n); return { b: ['새로 읽은 위험'], c: [], e: [] }; }, 10);
    expect(asked).toEqual(['rB']);
    expect(out.byId.a).toEqual({ b: ['기존 위험'], c: [], e: [] });
    expect(out.byId.b).toEqual({ b: ['새로 읽은 위험'], c: [], e: [] });
    expect(out.v).toBe(RISKS_V);
  });
});

import { risksRemaining } from '../../collector/sources/risks';
describe('risksRemaining', () => {
  it('counts companies whose risk titles still need reading under the current rule', () => {
    const rs = [rec({ id: 'a', corpCode: 'A' }), rec({ id: 'b', corpCode: 'B' }), rec({ id: 'c', corpCode: 'C' }), rec({ id: 'd' })];
    const old = { v: RISKS_V - 1, byId: { a: { b: ['x'], c: [], e: [] }, b: { none: true as const } } };
    expect(risksRemaining(rs, old, c => `r${c}`)).toBe(2);   // b(빈 것 다시), c(처음) — d는 신고서 번호 없음
    expect(risksRemaining(rs, { v: RISKS_V, byId: old.byId }, c => `r${c}`)).toBe(1);
  });
});

describe('2016~2017년 신고서 (제목 없이 가. 뒤에 긴 문단)', () => {
  const old = `<TITLE ATOC="Y">Ⅲ. 투자위험요소</TITLE><TITLE ATOC="Y">1. 사업위험</TITLE>
<TABLE><TR><TD><SPAN>가. </SPAN><SPAN>당사는 일반의약품인 첩부제(파스), 외용액제 등을 전문으로 생산하고 있습니다. 따라서 제약산업의 시장 환경에 따라 실적이 변동할 수 있습니다. 2015년 국내 의약품 시장규모는 19.24조원입니다.</SPAN></TD></TR></TABLE>
<TITLE ATOC="Y">2. 회사위험</TITLE><TABLE><TR><TD><SPAN>가. </SPAN><SPAN>당사는 코스닥시장 상장규정상 기술성장기업으로서 상장특례를 적용받아 상장을 추진하고 있으며 향후 수익성이 낮을 수 있습니다.</SPAN></TD></TR></TABLE>
<TITLE ATOC="Y">Ⅳ. 인수인의 의견(분석기관의 평가의견)</TITLE>`;
  it('uses the first sentence of each 가. paragraph when the section has no short titles', () => {
    const h = riskHeadings(riskSectionLines(old));
    expect(h.b).toEqual(['당사는 일반의약품인 첩부제(파스), 외용액제 등을 전문으로 생산하고 있습니다.']);
    expect(h.c.length).toBe(1);
  });
  it('keeps the special-track word found anywhere in the section', () => {
    expect(riskHeadings(riskSectionLines(old)).k).toBe('tech');
  });
  it('does not mix sentences into filings that have real short titles', () => {
    const xml = `<TITLE>Ⅲ. 투자위험요소</TITLE><TITLE>1. 사업위험</TITLE><P>가. 산업환경 변화에 따른 위험&cr;</P>
<P>나. 당사는 오랫동안 이 사업을 해 왔으며 앞으로도 시장의 변화에 맞추어 꾸준히 제품을 개발해 나갈 계획입니다. 그러나 결과는 알 수 없습니다.</P>
<TITLE>Ⅳ. 인수인의 의견</TITLE>`;
    const h = riskHeadings(riskSectionLines(xml));
    expect(h.b).toEqual(['산업환경 변화에 따른 위험']);
    expect(h.k).toBeUndefined();
  });
});

import { riskDetails } from '../../collector/sources/risks';
describe('riskDetails (제목 아래 요약 문단)', () => {
  const xml = `<TITLE>Ⅲ. 투자위험요소</TITLE><TITLE>1. 사업위험</TITLE>
<P>가. 국내외 경기 변동에 따른 불확실성 관련 위험&cr;</P>
<TABLE><TR><TD>당사가 영위하는 이차전지 전해질 제조 사업은 전방산업인 전기차 산업의 영향을 받습니다. 경기침체로 투자가 줄 수 있습니다.</TD></TR></TABLE>
<P>국내외 경기 변동은 당사의 실적에 부정적인 영향을 미칠 수 있습니다.</P>
<P>(1) 글로벌 경기 동향</P><P>2026년 IMF 전망에 따르면 세계 경제성장률은 3.1%입니다.</P>
<P>나. 원재료 가격 변동 위험 당사는 리튬을 주원료로 사용합니다. 가격이 오르면 원가가 오릅니다.</P>
<P>[원재료 가격 추이]</P>
<TITLE>2. 회사위험</TITLE><P>가. 특정 매출처 의존도 관련 위험</P><P>당사 매출의 70%가 A사에서 나옵니다.</P>
<TITLE>Ⅳ. 인수인의 의견</TITLE>`;
  it('keeps the summary paragraph written right under each title, up to the first sub-heading or table', () => {
    const d = riskDetails(riskSectionLines(xml));
    expect(d.b[0].t).toBe('국내외 경기 변동에 따른 불확실성 관련 위험');
    expect(d.b[0].s).toBe('당사가 영위하는 이차전지 전해질 제조 사업은 전방산업인 전기차 산업의 영향을 받습니다. 경기침체로 투자가 줄 수 있습니다. 국내외 경기 변동은 당사의 실적에 부정적인 영향을 미칠 수 있습니다.');
    expect(d.b[1]).toEqual({ t: '원재료 가격 변동 위험', s: '당사는 리튬을 주원료로 사용합니다. 가격이 오르면 원가가 오릅니다.' });
    expect(d.c[0]).toEqual({ t: '특정 매출처 의존도 관련 위험', s: '당사 매출의 70%가 A사에서 나옵니다.' });
  });
  it('cuts a long summary at a sentence end within 600 characters', () => {
    const long = '당사는 많은 위험에 노출되어 있습니다. '.repeat(40);
    const d = riskDetails(riskSectionLines(`<TITLE>Ⅲ. 투자위험요소</TITLE><TITLE>1. 사업위험</TITLE><P>가. 긴 위험</P><P>${long}</P><TITLE>Ⅳ. 인수인의 의견</TITLE>`));
    expect(d.b[0].s.length).toBeLessThanOrEqual(600);
    expect(d.b[0].s.endsWith('니다.')).toBe(true);
  });
});

import { updateRiskText, riskTextRemaining, RISK_TEXT_V } from '../../collector/sources/risks';
describe('updateRiskText', () => {
  const rs = [rec({ id: 'a', corpCode: '1', dates: { listing: '2025-01-01' } }), rec({ id: 'b', corpCode: '2', dates: { listing: '2024-01-01' } }), rec({ id: 'c', dates: { listing: '2024-01-01' } })];
  const d = { b: [{ t: '경기 위험', s: '경기가 나빠질 수 있습니다.' }], c: [], e: [] };
  it('reads companies without text, newest first, up to the limit, reusing documents already read', async () => {
    const asked: string[] = [];
    const out = await updateRiskText(rs, { v: RISK_TEXT_V, byId: {} }, c => `r${c}`, async n => { asked.push(n); return d; }, 1, new Map([['r2', null]]));
    expect(asked).toEqual(['r1']);
    expect(out.byId.a).toEqual(d);
    expect(out.byId.b).toEqual({ none: true });
    expect(out.byId.c).toBeUndefined();
    expect(riskTextRemaining(rs, out, c => `r${c}`)).toBe(0);
    expect(riskTextRemaining(rs, { v: RISK_TEXT_V, byId: {} }, c => `r${c}`)).toBe(2);
  });
});

describe('정정 신고서: 맨 앞 정정표에도 같은 제목이 있다 (2026-12-28, 88곳의 위험 제목이 정정표 조각으로 바뀌었던 일)', () => {
  const body = '<TITLE>III. 투자위험요소</TITLE><TITLE>1. 사업위험</TITLE><P>가. 경기 변동에 따른 위험</P><P>나. 경쟁 심화에 따른 위험</P><P>다. 환율 변동에 따른 위험</P><TITLE>IV. 인수인의 의견</TITLE><P>뒤</P>';
  const table = '<P>정 정 신 고 (보고)</P><TABLE><TR><TD>정 정 전</TD><TD>정 정 후</TD></TR><TR><TD>III. 투자위험요소</TD></TR><TR><TD>1. 사업위험</TD></TR><TR><TD>나. 경쟁 심화에 따른 위험</TD></TR></TABLE>';
  it('본문의 위험을 읽는다', () => {
    expect(riskHeadings(riskSectionLines(table + body)).b).toEqual(['경기 변동에 따른 위험', '경쟁 심화에 따른 위험', '환율 변동에 따른 위험']);
    expect(riskHeadings(riskSectionLines(body)).b).toHaveLength(3);
  });
  it('띄어 쓴 정정표(정 정 전)도 떼고 본문만 남긴다', () => {
    const doc = `${table}<P>【 대표이사등의 확인 】</P>${body}`;
    expect(correctedBody(doc)).not.toContain('정 정 전'); expect(correctedBody(doc)).toContain('경기 변동'); expect(correctedBody(body)).toBe(body);
  });
  it('다시 읽어 제목이 크게 줄면 앞서 읽은 값을 지킨다', () => {
    const v = (n: number) => ({ b: Array.from({ length: n }, (_, i) => `위험 ${i}`), c: [], e: [] });
    const r = keepFuller({ 가: v(40), 나: v(10), 다: v(3) }, { 가: v(6), 나: v(9), 다: { none: true }, 라: v(2) });
    expect(r.byId).toEqual({ 가: v(40), 나: v(9), 다: v(3), 라: v(2) }); expect(r.kept).toEqual(['가', '다']);
  });
});

describe('마지막 신고서의 여러 표기 (2026-12-29, 원문 142건을 대조해 찾은 놓침)', () => {
  const doc = (b: string, head = '<TITLE>1. 사업위험</TITLE>') => `<TITLE>III. 투자위험요소</TITLE>${head}${b}<TITLE>IV. 인수인의 의견(분석기관의 평가의견)</TITLE><P>가. 뒤의 위험</P>`;
  const b = (x: string, head?: string) => riskHeadings(riskSectionLines(doc(x, head))).b;
  it('제목 뒤에 빈칸 없이 본문이 붙어도 제목만 떼어 낸다', () => {
    expect(b('<P>가. 지적재산권 위험당사는 특허를 보유하고 있습니다.</P><P>나. 투자설명서 교부 관련 사항2009년 2월 4일 부로 시행된 법률입니다.</P><P>다. IT 신기술 변화에 따른 위험IT 서비스 산업은 빠르게 변합니다.</P><P>라. 재고 위험관리 실패 위험</P>'))
      .toEqual(['지적재산권 위험', '투자설명서 교부 관련 사항', 'IT 신기술 변화에 따른 위험', '재고 위험관리 실패 위험']);
  });
  it('정정하며 낱말마다 SPAN으로 쪼개진 제목을 이어 붙이고, 굵기가 바뀌는 곳에서 끝낸다', () => {
    expect(b('<TD>\n<SPAN USERMARK=" B">라</SPAN>\n<SPAN USERMARK=" B">. 청약자</SPAN>\n<SPAN USERMARK=" B"> 유형군별 배정비율 변동 가능성</SPAN>\n<SPAN>동 결과에 따라 바뀔 수 있습니다.</SPAN>\n</TD>')).toEqual(['청약자 유형군별 배정비율 변동 가능성']);
  });
  it('한 문단에 &cr;로 이어 쓴 여러 항목을 나눈다', () => {
    expect(b('<P>가. 첫째 위험&cr;&cr;앞의 설명입니다.&cr;&cr;<SPAN USERMARK=" B">나. 둘째 위험&cr;</SPAN>\n<SPAN>설명입니다.</SPAN></P>')).toEqual(['첫째 위험', '둘째 위험']);
  });
  it('본문에서 IV장을 가리키는 말은 장의 끝이 아니고, 장 제목 태그가 있는 곳이 본문이다', () => {
    expect(b('<P>가. 첫째 위험</P><P><SPAN>IV. 인수인의 의견</SPAN>을 참조하십시오.</P><P>나. 둘째 위험</P>')).toEqual(['첫째 위험', '둘째 위험']);
    const front = `<P>III. 투자위험요소</P>${'<P>앞쪽 요약</P>'.repeat(400)}`; expect(riskHeadings(riskSectionLines(front + doc('<P>가. 첫째 위험</P>'))).b).toEqual(['첫째 위험']);
  });
  it('"1. 사업위험" 줄이 없으면 회사위험 앞을 사업위험으로 보고, 짧은 제목이 거의 없으면 문단 첫 문장을 쓴다', () => {
    expect(b('<P>가. 시장 경쟁심화 위험</P><TITLE>2. 회사위험</TITLE><P>가. 편중 위험</P>', '')).toEqual(['시장 경쟁심화 위험']);
    const t = ['가', '나', '다', '라'].map(k => `<P>[경기 위험]${k}. 당사의 ${k} 제품은 경기에 민감하지 않은 소비재입니다. 그러나 다릅니다.</P>`).join(''); expect(b(`${t}<P>마. 지분 포함</P>`)).toHaveLength(4);
  });
});
