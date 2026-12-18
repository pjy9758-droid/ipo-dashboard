import { describe, it, expect } from 'vitest';
import { THEME_GROUPS, keywordHits, themesOf, KEYWORDS } from '@/lib/themes';

describe('theme rules', () => {
  it('every theme has keywords and belongs to one group', () => {
    const names = THEME_GROUPS.flatMap(g => g.themes.map(t => t.name));
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBeGreaterThanOrEqual(35);
    for (const g of THEME_GROUPS) for (const t of g.themes) expect(t.keywords.length).toBeGreaterThan(0);
  });

  it('English acronyms match only as whole words', () => {
    const h = keywordHits('BUSINESS 모델과 ESS 사업, ROADCAST', '');
    expect(h['ESS']).toEqual([0, 1]);
    expect(h['ADC']).toBeUndefined();
  });

  it('a keyword in the business overview head is enough', () => {
    const head = '당사는 협동로봇을 개발합니다.';
    expect(themesOf(keywordHits(head, head))).toContain('협동로봇');
  });

  it('a passing mention deep in the text is not enough', () => {
    const body = '당사는 화장품을 판매합니다.' + ' 매출 '.repeat(500) + '향후 생성형 AI를 활용할 계획입니다.';
    const t = themesOf(keywordHits(body, body.slice(0, 300)));
    expect(t).not.toContain('생성형 AI·LLM');
  });

  it('three mentions anywhere count', () => {
    const body = '서문 '.repeat(800) + 'HBM 장비, HBM 공정, HBM 고객';
    expect(themesOf(keywordHits(body, body.slice(0, 300)))).toContain('HBM·첨단 패키징');
  });

  it('KEYWORDS lists every keyword once', () => {
    expect(new Set(KEYWORDS).size).toBe(KEYWORDS.length);
  });
});
