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
