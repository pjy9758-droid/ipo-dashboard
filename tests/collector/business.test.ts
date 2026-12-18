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
    expect(themes('clobot')).toEqual(expect.arrayContaining(['서비스·물류 로봇']));
    expect(themes('nuen')).toEqual(expect.arrayContaining(['AI 데이터·분석']));
    expect(themes('dalba')).toEqual(expect.arrayContaining(['K-뷰티']));
    expect(themes('anterogen')).toEqual(expect.arrayContaining(['세포·유전자 치료']));
    expect(themes('mirae')).not.toContain('2차전지 소재');
  });
});

import { updateThemes, THEMES_V } from '../../collector/sources/business';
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
    expect(out.byId.a).toEqual({ none: true });
  });
  it('a new keyword version starts over', async () => {
    const out = await updateThemes([R('a', '2026-01-01', 'c')], { v: THEMES_V - 1, byId: { z: { s: 'x', h: {} } } }, () => '1', async () => doc, 5);
    expect(out.byId.z).toBeUndefined();
    expect(out.v).toBe(THEMES_V);
  });
});
