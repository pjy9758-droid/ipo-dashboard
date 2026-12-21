import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { businessText } from '../../collector/sources/business';
import { keywordHits, themesOf } from '@/lib/themes';

const fx = (n: string) => readFileSync(`tests/fixtures/business/${n}.txt`, 'utf-8');
const themes = (n: string) => { const b = businessText(fx(n))!; return themesOf(keywordHits(b.body, b.head), b.summary); };

describe('businessText from a prospectus', () => {
  it('skips the table of contents and starts at the real overview', () => {
    const b = businessText(fx('mirae'))!;
    expect(b.head.startsWith('1. 사업의 개요 미래반도체')).toBe(true);
    expect(b.summary).toMatch(/^미래반도체\(주\).*반도체 유통업을 주사업으로 하고 있습니다\.$/);
  });
  it('returns nothing when there is no business section', () => {
    expect(businessText('투자설명서 요약 정보만 있습니다.')).toBeUndefined();
  });
  it('tags real companies with narrow themes', () => {
    expect(themes('clobot')).toEqual(expect.arrayContaining(['로봇']));
    expect(themes('nuen')).toEqual(expect.arrayContaining(['AI 데이터·분석']));
    expect(themes('dalba')).toEqual(expect.arrayContaining(['K-뷰티']));
    expect(themes('anterogen')).toEqual(expect.arrayContaining(['세포·유전자 치료']));
    expect(themes('mirae')).not.toContain('2차전지');
  });
});

import { updateThemes, THEMES_V, KEYWORDS_V } from '../../collector/sources/business';
import { rec } from '../helpers/record';

describe('updateThemes', () => {
  const R = (id: string, listing: string, corpCode?: string) => rec({ id, name: id, corpCode, dates: { listing } });
  const doc = '1. 사업의 개요 당사는 협동로봇을 만듭니다. 2. 주요 제품 협동로봇 A';
  it('reads the first prospectus, newest listings first, up to the limit, and keeps earlier results', async () => {
    const seen: string[] = [];
    const out = await updateThemes([R('old', '2017-01-01', 'c1'), R('new', '2026-01-01', 'c2'), R('none', '2026-02-01')],
      { v: THEMES_V, byId: { kept: { s: '이전', h: {} } } },
      c => ({ c1: '2016000001', c2: '2025000002' } as Record<string, string>)[c], async n => { seen.push(n); return doc; }, 1);
    expect(seen).toEqual(['2025000002']);
    const e = out.byId.new as { s: string; h: Record<string, [number, number]> };
    expect(e.s).toBe('당사는 협동로봇을 만듭니다.');
    expect(e.h['협동로봇']).toEqual([2, 2]);
    expect(out.byId.kept).toBeTruthy();
    expect(out.byId.old).toBeUndefined();
  });
  it('a filing with no business section is remembered so it is not fetched again', async () => {
    const out = await updateThemes([R('a', '2026-01-01', 'c')], { v: THEMES_V, byId: {} }, () => '1', async () => '요약만', 5);
    expect(out.byId.a).toEqual({ none: true, k: KEYWORDS_V });
  });
  it('a new keyword version starts over', async () => {
    const out = await updateThemes([R('a', '2026-01-01', 'c')], { v: THEMES_V - 1, byId: { z: { s: 'x', h: {} } } }, () => '1', async () => doc, 5);
    expect(out.byId.z).toBeUndefined();
    expect(out.v).toBe(THEMES_V);
  });
  it('after keywords are added, old counts stay until each company is recounted, new companies first', async () => {
    const seen: string[] = [];
    const prev = { v: THEMES_V, byId: { a: { s: '이전 a', h: {} }, b: { s: '이전 b', h: {} } } };
    const codes: Record<string, string> = { ca: '1', cb: '2', cn: '3' };
    const out = await updateThemes([R('a', '2020-01-01', 'ca'), R('b', '2024-01-01', 'cb'), R('n', '2026-01-01', 'cn')], prev,
      c => codes[c], async n => { seen.push(n); return doc; }, 2);
    expect(seen).toEqual(['3', '2']);                                  // 새 회사 먼저, 그다음 최근 상장 순으로 다시 셈
    expect((out.byId.b as { k?: number }).k).toBe(KEYWORDS_V);
    expect(out.byId.a).toEqual({ s: '이전 a', h: {} });               // 아직 다시 세지 않은 곳은 예전 값 유지
  });
});


describe('summary skips the glossary in front of the overview', () => {
  const doc = (lead: string) => `1. 사업의 개요 ${lead} 2. 주요 제품 및 서비스 제품 설명 3. 원재료 및 생산설비`;
  it('picks the first real sentence about the company, not the term table', () => {
    const b = businessText(doc('당사가 영위하고 있는 사업의 이해도를 제고하기 위해 주요 용어 해설표를 아래와 같이 기재합니다. [주요 용어 설명] 용어 설명 AX (AI Transformation) AI를 통한 디지털 전환을 의미함. 가. 사업 개요 당사는 영상 분석 AI 솔루션을 개발하여 공공기관에 공급하고 있습니다. 나머지 내용입니다.'))!;
    expect(b.summary).toBe('당사는 영상 분석 AI 솔루션을 개발하여 공공기관에 공급하고 있습니다.');
  });
  it('leaves the summary empty when only glossary text is found', () => {
    const b = businessText(doc('[주요 용어 설명] 용어 해설 엑스선 산란선 저감 그리드 엑스선 촬영시 인체를 통과하면서 생기는 산란선을 줄이는 장치'))!;
    expect(b.summary).toBe('');
  });
});

import { themesRemaining } from '../../collector/sources/business';
describe('themesRemaining (다시 읽을 회사가 몇 곳 남았나)', () => {
  it('counts companies never read or read with an older keyword version, only when a filing exists', () => {
    const recs = [rec({ id: 'a', corpCode: 'c1' }), rec({ id: 'b', corpCode: 'c2' }), rec({ id: 'c', corpCode: 'c3' }), rec({ id: 'd' })];
    const prev = { v: THEMES_V, byId: { a: { s: 'x', h: {}, k: KEYWORDS_V }, b: { s: 'y', h: {}, k: KEYWORDS_V - 1 } } };
    expect(themesRemaining(recs, prev as never, c => (c === 'c4' ? undefined : 'r'))).toBe(2);   // b(옛 버전) + c(처음)
  });
});
