/**
 * 공모 회사의 테마. 증권신고서 '사업의 개요'와 '주요 제품' 글에서 낱말을 찾는다.
 * 사업의 개요 앞부분(1,500자)에 한 번 나오거나, 사업 내용 전체에 세 번 이상 나와야 그 테마로 본다
 * (지나가듯 한 번 쓴 '향후 AI 활용' 같은 문장은 걸리지 않게).
 */
export interface Theme { name: string; keywords: string[] }
export interface ThemeGroup { group: string; themes: Theme[] }

const t = (name: string, ...keywords: string[]): Theme => ({ name, keywords });

export const THEME_GROUPS: ThemeGroup[] = [
  { group: 'AI', themes: [
    t('생성형 AI·LLM', '생성형 AI', '생성형AI', '생성AI', 'LLM', '거대언어모델', '대규모 언어모델', '초거대 AI', 'sLLM'),
    t('AI 비전·영상 분석', '비전 AI', '영상 분석', '영상분석', '컴퓨터 비전', '객체 인식', '영상인식'),
    t('AI 반도체', 'NPU', 'AI 반도체', 'AI반도체', '인공지능 반도체', '뉴로모픽'),
    t('의료 AI', '의료 AI', '의료AI', '의료 인공지능', 'AI 진단', '디지털 병리', '의료영상 분석'),
    t('AI 데이터·분석', '빅데이터 분석', '데이터 라벨링', 'AI 학습 데이터', '학습데이터', 'AI 분석', 'AI 기반의 빅데이터'),
  ] },
  { group: '로봇', themes: [
    t('휴머노이드', '휴머노이드'),
    t('협동로봇', '협동로봇', '협동 로봇', '코봇'),
    t('서비스·물류 로봇', '서비스 로봇', '서비스로봇', '배송 로봇', '배송로봇', '자율주행 로봇', '물류 로봇', '물류로봇', 'AMR', '안내 로봇', '로봇 서비스', '로봇 솔루션'),
    t('로봇 부품', '감속기', '액추에이터', '로봇 관절', '서보모터'),
    t('의료·재활 로봇', '수술로봇', '수술 로봇', '재활로봇', '재활 로봇'),
    t('산업 자동화', '스마트팩토리', '스마트 팩토리', '공장 자동화', '머신비전'),
  ] },
  { group: '반도체', themes: [
    t('HBM·첨단 패키징', 'HBM', '고대역폭 메모리', '첨단 패키징', '어드밴스드 패키징', 'TSV', '하이브리드 본딩', 'CoWoS'),
    t('반도체 장비', '반도체 장비', '반도체 제조장비', '반도체 제조 장비', '증착 장비', '식각 장비', '세정 장비'),
    t('반도체 소재·부품', '반도체 소재', '프리커서', '포토레지스트', '반도체 부품', '쿼츠', '웨이퍼'),
    t('반도체 테스트·후공정', '프로브카드', '프로브 카드', '테스트 소켓', '테스트소켓', '번인', '후공정', 'OSAT'),
    t('팹리스·설계', '팹리스', 'Fabless', '시스템반도체 설계', '디자인하우스', 'ASIC'),
    t('반도체 유통', '반도체 유통', '반도체 대리점'),
  ] },
  { group: '2차전지·에너지', themes: [
    t('2차전지 소재', '양극재', '음극재', '전해액', '분리막', '동박', '전구체'),
    t('2차전지 장비·부품', '2차전지 장비', '이차전지 장비', '배터리 장비', '2차전지 부품', '이차전지 부품', '배터리 부품'),
    t('전고체·차세대 전지', '전고체', '리튬메탈', '나트륨 이온'),
    t('ESS', 'ESS', '에너지저장장치', '에너지 저장 장치', '에너지저장시스템'),
    t('원전·SMR', '원자력', '원전', 'SMR', '소형모듈원자로'),
    t('전력기기', '변압기', '배전반', '차단기', '전력기기', '전력 기기', '초고압', '전력케이블', '전력 케이블'),
    t('수소·연료전지', '수소', '연료전지', '수전해'),
    t('태양광·풍력', '태양광', '풍력', '태양전지'),
  ] },
  { group: '방산·우주·모빌리티', themes: [
    t('방산', '방산', '방위산업', '국방', '무기체계', '유도무기', '탄약'),
    t('우주·위성', '위성', '발사체', '우주항공', '우주 산업', '우주산업'),
    t('드론·UAM', '드론', 'UAM', '도심항공', '무인기', '무인 항공'),
    t('조선·해양', '조선소', '조선업', '선박', '해양플랜트', 'LNG선'),
    t('자율주행·전장', '자율주행차', '자율주행 차량', '자율주행 자동차', '라이다', 'LiDAR', 'ADAS', '전장부품', '전장 부품', '차량용 반도체'),
  ] },
  { group: '바이오·헬스', themes: [
    t('ADC·항체', 'ADC', '항체-약물 접합', '항체약물접합', '이중항체', '항체 신약', '항체신약'),
    t('세포·유전자 치료', '세포치료', '유전자치료', 'CAR-T', '줄기세포', 'mRNA', '유전자 편집', '유전자편집'),
    t('비만·대사 질환', 'GLP-1', '비만 치료', '비만치료', '대사질환', 'MASH', 'NASH'),
    t('약물 전달(DDS)', '약물전달', '약물 전달', 'DDS', 'SC 제형', '피하주사 제형'),
    t('CDMO', 'CDMO', 'CMO', '위탁개발생산', '위탁생산'),
    t('체외진단', '체외진단', '진단키트', '진단 키트', '분자진단', '면역진단'),
    t('미용 의료·톡신', '보툴리눔', '톡신', '필러', '미용 의료기기', '에스테틱', 'HIFU'),
    t('디지털 헬스', '디지털 치료제', '디지털치료기기', '원격의료', '디지털 헬스', '디지털헬스'),
  ] },
  { group: '소비재·콘텐츠', themes: [
    t('K-뷰티', '화장품', '스킨케어', '기초화장품', '색조'),
    t('K-푸드', '가공식품', '냉동식품', '라면', '간편식', 'HMR'),
    t('엔터·콘텐츠', '엔터테인먼트', '아티스트', '음반', '드라마 제작', '웹툰', '콘텐츠 제작'),
    t('게임', '게임 개발', '모바일 게임', '게임 퍼블리싱', 'MMORPG'),
  ] },
  { group: 'IT·통신', themes: [
    t('사이버 보안', '정보보안', '정보 보안', '보안 솔루션', '사이버 보안', '사이버보안'),
    t('클라우드·데이터센터', '클라우드', '데이터센터', 'SaaS', 'IDC'),
    t('핀테크·블록체인', '핀테크', '간편결제', '블록체인', '가상자산', '디지털자산'),
    t('양자 기술', '양자암호', '양자컴퓨터', '양자 컴퓨팅', '양자컴퓨팅'),
    t('광통신·5G', '광통신', '광트랜시버', '광모듈', '5G', '6G'),
    t('디스플레이', 'OLED', '마이크로LED', '디스플레이 장비', '디스플레이 소재'),
  ] },
];

export const KEYWORDS: string[] = [...new Set(THEME_GROUPS.flatMap(g => g.themes.flatMap(x => x.keywords)))];
export const THEMES: string[] = THEME_GROUPS.flatMap(g => g.themes.map(x => x.name));
export const groupOf = (theme: string) => THEME_GROUPS.find(g => g.themes.some(x => x.name === theme))?.group;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 영문 약어는 앞뒤가 영문이 아닐 때만 (BUSINESS 안의 ESS 같은 것은 빼고) */
const pattern = (k: string) => new RegExp(/[A-Za-z]/.test(k) ? `(?<![A-Za-z])${esc(k)}(?![A-Za-z])` : esc(k), 'g');
const PATTERNS = KEYWORDS.map(k => [k, pattern(k)] as const);

/** 낱말 → [사업의 개요 앞부분에 나온 수, 전체에 나온 수]. 한 번도 안 나온 낱말은 없다 */
export function keywordHits(body: string, head: string): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  for (const [k, re] of PATTERNS) {
    const total = body.match(re)?.length ?? 0;
    if (total) out[k] = [head.match(re)?.length ?? 0, total];
  }
  return out;
}

export function themesOf(hits: Record<string, [number, number]>): string[] {
  const out: string[] = [];
  for (const g of THEME_GROUPS) for (const th of g.themes) {
    let head = 0, total = 0;
    for (const k of th.keywords) { const h = hits[k]; if (h) { head += h[0]; total += h[1]; } }
    if (head >= 1 || total >= 3) out.push(th.name);
  }
  return out;
}
