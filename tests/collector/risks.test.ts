import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { riskSectionLines, riskHeadings } from '../../collector/sources/risks';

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
