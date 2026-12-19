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

  it('a keyword in the one-line business summary is enough', () => {
    const head = '당사는 협동로봇을 개발합니다.';
    expect(themesOf(keywordHits(head, head), '당사는 협동로봇을 개발합니다.')).toContain('로봇');
  });

  it('in the overview head it must come up at least twice in the text', () => {
    const once = '당사는 정밀부품을 만들며 협동로봇 고객사가 있습니다.';
    expect(themesOf(keywordHits(once, once), '당사는 정밀부품을 만듭니다.')).not.toContain('로봇');
    const twice = once + ' 협동로봇용 부품 매출이 늘었습니다.';
    expect(themesOf(keywordHits(twice, twice), '당사는 정밀부품을 만듭니다.')).toContain('로봇');
  });

  it('mentions only deep in the text do not count, however many', () => {
    const body = '서문 '.repeat(800) + 'HBM 장비, HBM 공정, HBM 고객, HBM 매출';
    expect(themesOf(keywordHits(body, body.slice(0, 300)), '당사는 장비를 만듭니다.')).not.toContain('HBM·첨단 패키징');
  });

  it('a passing mention deep in the text is not enough', () => {
    const body = '당사는 화장품을 판매합니다.' + ' 매출 '.repeat(500) + '향후 생성형 AI를 활용할 계획입니다.';
    expect(themesOf(keywordHits(body, body.slice(0, 300)), '당사는 화장품을 판매합니다.')).not.toContain('생성형 AI·LLM');
  });

  it('common words like 선박 or 클라우드 count only when the summary says so', () => {
    const body = '당사는 바이오에너지 사업을 합니다. 선박 연료로 쓰이며 선박 고객과 선박 운항사에 공급하고 클라우드로 관리하며 클라우드 서비스를 씁니다.';
    const t = themesOf(keywordHits(body, body), '당사는 바이오에너지 사업을 영위합니다.');
    expect(t).not.toContain('조선·해양');
    expect(t).not.toContain('클라우드·데이터센터');
    expect(themesOf(keywordHits(body, body), '당사는 선박 엔진 부품을 만듭니다.')).toContain('조선·해양');
  });

  it('a glossary caught as the summary is not treated as one', () => {
    const body = '당사는 원료의약품을 만듭니다. 원료의약품 매출.';
    expect(themesOf(keywordHits(body, body), '[용어 설명] 용어 해설 CAR-T 세포치료 mRNA 유전자치료')).not.toContain('세포·유전자 치료');
  });

  it('keeps at most three themes, the strongest first', () => {
    const body = '당사는 방산 기업입니다. 방산 방산 방산 국방 무기체계. 위성 발사체 발사체. 드론 드론. 수소 연료전지 연료전지. 원전 원전.';
    const t = themesOf(keywordHits(body, body), '당사는 방산 무기체계를 만드는 기업입니다.');
    expect(t.length).toBe(3);
    expect(t[0]).toBe('방산');
  });

  it('robots are one theme: 휴머노이드, 협동로봇, 물류·의료 로봇, 감속기 all count as 로봇', () => {
    for (const k of ['휴머노이드', '협동로봇', '물류로봇', '수술로봇', '감속기', '스마트팩토리', '머신비전']) {
      const body = `당사는 ${k} 사업을 합니다.`;
      expect(themesOf(keywordHits(body, body), body)).toEqual(['로봇']);
    }
    expect(THEME_GROUPS.find(g => g.group === '로봇')!.themes.map(t => t.name)).toContain('로봇');
  });

  it('KEYWORDS lists every keyword once', () => {
    expect(new Set(KEYWORDS).size).toBe(KEYWORDS.length);
  });
});

describe('로봇 group', () => {
  it('holds a single theme 로봇 (산업 자동화 merged in)', () => {
    expect(THEME_GROUPS.find(g => g.group === '로봇')!.themes.map(t => t.name)).toEqual(['로봇']);
  });
});
