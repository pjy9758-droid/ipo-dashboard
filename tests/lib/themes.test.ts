import { describe, it, expect } from 'vitest';
import { THEME_GROUPS, keywordHits, themesOf, KEYWORDS, groupOf } from '@/lib/themes';

describe('theme rules', () => {
  it('every theme has keywords or is set from products, and belongs to one group', () => {
    const names = THEME_GROUPS.flatMap(g => g.themes.map(t => t.name));
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBeGreaterThanOrEqual(35);
    for (const g of THEME_GROUPS) for (const t of g.themes) if (!['의료기기', '제약', '전기차 충전', '발전 기자재', '자동차 부품', '패션'].includes(t.name)) expect(t.keywords.length).toBeGreaterThan(0);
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
    expect(themesOf(keywordHits(body, body.slice(0, 300)), '당사는 장비를 만듭니다.')).not.toContain('후공정·패키징');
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

describe('merged themes', () => {
  const names = THEME_GROUPS.flatMap(g => g.themes.map(t => t.name));
  it('small or overlapping themes are merged', () => {
    for (const gone of ['2차전지 소재', '2차전지 장비·부품', '전고체·차세대 전지', 'HBM·첨단 패키징', '반도체 테스트·후공정', '반도체 유통', '우주·위성', '드론·UAM', '의료 AI', '디지털 헬스', '양자 기술'])
      expect(names).not.toContain(gone);
    for (const kept of ['2차전지', '후공정·패키징', '반도체 소재·부품', '우주·항공', '디지털 헬스·의료 AI']) expect(names).toContain(kept);
  });
  it('old keywords land in the merged theme', () => {
    const one = (k: string) => { const b = `당사는 ${k} 사업을 합니다.`; return themesOf(keywordHits(b, b), b); };
    expect(one('전고체')).toEqual(['2차전지']);
    expect(one('양극재')).toEqual(['2차전지']);
    expect(one('프로브카드')).toEqual(['후공정·패키징']);
    expect(one('HBM')).toEqual(['후공정·패키징']);
    expect(one('반도체 유통')).toContain('반도체 소재·부품');
    expect(one('드론')).toEqual(['우주·항공']);
    expect(one('발사체')).toEqual(['우주·항공']);
    expect(one('디지털 치료제')).toEqual(['디지털 헬스·의료 AI']);
    expect(one('의료 AI')).toEqual(['디지털 헬스·의료 AI']);
  });
});

describe('신약 개발 theme', () => {
  const one = (b: string) => themesOf(keywordHits(b, b), b);
  it('is in 바이오·헬스 and catches new-drug developers', () => {
    expect(groupOf('신약 개발')).toBe('바이오·헬스');
    expect(one('당사는 2019년 3월 설립된 합성신약 개발 전문기업으로')).toContain('신약 개발');
    expect(one('혁신신약개발 전문 벤처기업')).toContain('신약 개발');
    expect(one('당사는 임상 2상을 진행 중인 신약 후보물질을 보유')).toContain('신약 개발');
  });
  it('does not tag a cosmetics or chip company', () => {
    expect(one('당사는 기초화장품을 만듭니다.')).not.toContain('신약 개발');
  });
});


import { removeThemes } from '@/lib/themes';
describe('removeThemes (회사별로 뺀 테마)', () => {
  it('drops 신약 개발 from 에스티팜 and 애니젠 and leaves their other themes and other companies alone', () => {
    const info = { '00871833-20160316': { t: ['CDMO', '신약 개발'] }, '00808086-20160822': { t: ['신약 개발', 'K-뷰티'], s: 'x' }, other: { t: ['신약 개발'] } };
    expect(removeThemes(info)).toEqual({ '00871833-20160316': { t: ['CDMO'] }, '00808086-20160822': { t: ['K-뷰티'], s: 'x' }, other: { t: ['신약 개발'] } });
  });
});

import { mainThemeOnly } from '@/lib/themes';
describe('mainThemeOnly (한 회사는 한 테마)', () => {
  it('keeps only the strongest theme per company', () => {
    expect(mainThemeOnly({ a: { t: ['로봇', '방산'], s: 'x' }, b: { t: [] }, c: { t: ['신약 개발'] } }))
      .toEqual({ a: { t: ['로봇'], s: 'x' }, b: { t: [] }, c: { t: ['신약 개발'] } });
  });
});

import { themeBasis } from '@/lib/themes';
describe('themeBasis (테마를 정한 근거)', () => {
  it('names the summary keyword and the counted keywords in the business section', () => {
    const b = themeBasis({ '휴머노이드': [3, 12], '협동로봇': [1, 4] }, '당사는 협동로봇을 만듭니다.', '로봇');
    expect(b).toContain("한 줄 요약에 '협동로봇'");
    expect(b).toContain("'휴머노이드' 12회");
    expect(b).toContain("'협동로봇' 4회");
    expect(b).toContain('앞부분 4회');
  });
  it('without a summary match shows only the counts', () => {
    expect(themeBasis({ '휴머노이드': [2, 5] }, '', '로봇')).toBe("신고서 사업 개요에 '휴머노이드' 5회 (앞부분 2회)");
  });
  it('gives nothing for an unknown theme', () => {
    expect(themeBasis({}, '', '없는테마')).toBe('');
  });
});

import { withBasis } from '@/lib/themes';
describe('withBasis', () => {
  it('adds the basis for the main theme, or says AI chose it', () => {
    const out = withBasis({ a: { t: ['로봇'], s: '' }, b: { t: ['로봇'] }, c: { t: [] } },
      { a: { h: { '휴머노이드': [1, 3] }, s: '' }, b: { h: { '휴머노이드': [1, 3] }, s: '' } }, { b: ['로봇'] });
    expect(out.a.b).toBe("신고서 사업 개요에 '휴머노이드' 3회 (앞부분 1회)");
    expect(out.b.b).toBe("AI가 증권신고서 사업 내용을 읽고 정함, 신고서 사업 개요에 '휴머노이드' 3회 (앞부분 1회)");
    expect(out.c.b).toBeUndefined();
  });
});

import { productTheme, fillFromProducts, groupOf as groupName } from '@/lib/themes';
describe('신고서가 아직 없는 회사는 주요 제품으로 테마를 정한다', () => {
  it.each([
    ['화장품 ODM 및 브랜드', 'K-뷰티'], ['자율주행 AI 소프트웨어 솔루션', '자율주행·전장'], ['밀리미터파 레이더 센서(BSR, RTS 등)', '자율주행·전장'],
    ['산업용 자율주행로봇, 자율주행플랫폼(TCS)', '로봇'], ['산업자동화 솔루션(SCADA, PLC, HMI 등)', '로봇'], ['반도체 플라즈마 발생 장비', '반도체 장비'], ['반도체 테스트 핸들러', '후공정·패키징'],
    ['플랫폼 기반 주문형 시스템반도체', '팹리스·설계'], ['고압산소치료챔버(HBOT)', '의료기기'], ['웨어러블 패치형 환자 감시장치(HiCardi)', '의료기기'],
    ['전기차 충전 서비스, 전기차 충전기', '전기차 충전'], ['전문의약품', '제약'], ['흑연펠트전극(GFE), 탄소기재(CS), 기체확산층(GDL)', '수소·연료전지'], ['선글라스, 안경 등', '패션'], ['온디바이스 AI 바디캠', 'AI 비전·영상 분석'], ['펩타이드 기반 면역매개 염증질환 치료제(PEPTIROID)', '신약 개발'], ['CD19 표적 CAR-T 치료제', '세포·유전자 치료'],
    ['디지털송금서비스, 편의서비스, 선불카드서비스', '핀테크·블록체인'], ['해킹방지 솔루션, 피싱방지 솔루션', '사이버 보안'], ['Hybrid Cloud, Public Cloud', '클라우드·데이터센터'],
    ['패션 플랫폼(무신사, 29CM), 패션 브랜드', '패션'], ['자동차 부품(HPCU 부품 및 하우징 등)', '자동차 부품'], ['군용 임베디드 컴퓨터', '방산'], ['자가면역질환 치료를 위한 이뮨펩타이드', '신약 개발'], ['에너지 기자재, 발전 기자재, 친환경 발전 기자재', '발전 기자재'],
  ])('%s → %s', (p, th) => { expect(productTheme(p)).toBe(th); expect(groupName(th)).toBeTruthy(); });
  it.each(['카지노 모니터', '골프 론치모니터', '초음파 검사장비, 표면 검사장비', '호탤앤리조트 운영업', '경비 및 경호 서비스업', '비금융지주회사', '패션 임대업 및 호텔업', '카지노 모니터, 자동차 전장 모니터', '', undefined])('%s stays blank', p => expect(productTheme(p)).toBeUndefined());
  it('fills only companies without a theme and says where it came from', () => {
    const out = fillFromProducts({ a: { t: ['로봇'] }, b: { t: [], s: '요약' } }, [{ id: 'a', profile: { mainProducts: '화장품' } }, { id: 'b', profile: { mainProducts: '화장품' } }, { id: 'c', profile: { mainProducts: '전해액' } }, { id: 'd' }] as never);
    expect(out).toEqual({ a: { t: ['로봇'] }, b: { t: ['K-뷰티'], s: '요약', b: "KIND 회사 개요의 주요 제품 '화장품'" }, c: { t: ['2차전지'], b: "KIND 회사 개요의 주요 제품 '전해액'" } });
  });
});

import { robotNames } from '@/lib/themes';
import { loadThemes, loadRecords } from '@/lib/data';
describe('이름에 로봇이 들어간 회사는 로봇 테마 (사용자 결정, 2026-12-29)', () => {
  it('주요 제품도 로봇일 때만 옮기고, 이름만 로봇인 회사는 그대로 둔다', () => {
    const recs = [{ id: 'a', name: '갑로보틱스' }, { id: 'b', name: '을건설로봇' }, { id: 'c', name: '병로봇', profile: { mainProducts: '로봇 플랫폼' } }, { id: 'd', name: '정소프트' }, { id: 'e', name: '무로보틱스' }];
    const out = robotNames({ a: { t: ['디스플레이'], s: '요약' }, b: { t: [] }, c: { t: ['클라우드·데이터센터'] }, d: { t: ['게임'] } }, recs, { 갑로보틱스: '취출로봇, 사출장비', 을건설로봇: '콘크리트 펌프카', 정소프트: '로봇 게임', 무로보틱스: 'AMR/AGV' });
    expect(out).toEqual({ a: { t: ['로봇'], s: '요약', b: "회사 이름과 주요 제품 '취출로봇, 사출장비'" }, b: { t: [] }, c: { t: ['로봇'], b: "회사 이름과 주요 제품 '로봇 플랫폼'" }, d: { t: ['게임'] }, e: { t: ['로봇'], b: "회사 이름과 주요 제품 'AMR/AGV'" } });
  });
  it('실제 자료: 빅웨이브로보틱스는 로봇, 전진건설로봇은 아니다', () => {
    const th = loadThemes(), of = (n: string) => th[loadRecords().find(r => r.name === n)!.id];
    for (const n of ['빅웨이브로보틱스', '유일로보틱스', '엔젤로보틱스', '티엑스알로보틱스']) expect(of(n), n).toEqual(['로봇']);
    expect(of('전진건설로봇')).not.toContain('로봇');
  });
});
