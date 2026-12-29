/**
 * 공모 회사의 테마. 증권신고서 '사업의 개요'와 '주요 제품' 글에서 낱말을 찾는다.
 * 기준은 themesOf 위 설명 (한 줄 요약에 나오거나, 앞부분에 나오고 두 번 이상, 최대 3개).
 */
export interface Theme { name: string; keywords: string[] }
export interface ThemeGroup { group: string; themes: Theme[] }

const t = (name: string, ...keywords: string[]): Theme => ({ name, keywords });

export const THEME_GROUPS: ThemeGroup[] = [
  { group: 'AI', themes: [
    t('생성형 AI·LLM', '생성형 AI', '생성형AI', '생성AI', 'LLM', '거대언어모델', '대규모 언어모델', '초거대 AI', 'sLLM'),
    t('AI 비전·영상 분석', '비전 AI', '영상 분석', '영상분석', '컴퓨터 비전', '객체 인식', '영상인식'),
    t('AI 반도체', 'NPU', 'AI 반도체', 'AI반도체', '인공지능 반도체', '뉴로모픽'),
    t('AI 데이터·분석', '빅데이터 분석', '데이터 라벨링', 'AI 학습 데이터', '학습데이터', 'AI 분석', 'AI 기반의 빅데이터'),
  ] },
  { group: '로봇', themes: [
    // 로봇은 범위가 넓어 하나로 묶는다 (휴머노이드·협동·서비스·물류·의료·부품·공장 자동화)
    t('로봇', '휴머노이드', '협동로봇', '협동 로봇', '코봇', '서비스 로봇', '서비스로봇', '배송 로봇', '배송로봇', '자율주행 로봇', '물류 로봇', '물류로봇', 'AMR', '안내 로봇', '로봇 서비스', '로봇 솔루션',
      '감속기', '액추에이터', '로봇 관절', '서보모터', '수술로봇', '수술 로봇', '재활로봇', '재활 로봇',
      '스마트팩토리', '스마트 팩토리', '공장 자동화', '머신비전'),
  ] },
  { group: '반도체', themes: [
    t('후공정·패키징', 'HBM', '고대역폭 메모리', '첨단 패키징', '어드밴스드 패키징', 'TSV', '하이브리드 본딩', 'CoWoS', '프로브카드', '프로브 카드', '테스트 소켓', '테스트소켓', '번인', '후공정', 'OSAT'),
    t('반도체 장비', '반도체 장비', '반도체 제조장비', '반도체 제조 장비', '증착 장비', '식각 장비', '세정 장비'),
    t('반도체 소재·부품', '반도체 소재', '프리커서', '포토레지스트', '반도체 부품', '쿼츠', '웨이퍼', '반도체 유통', '반도체 대리점'),
    t('팹리스·설계', '팹리스', 'Fabless', '시스템반도체 설계', '디자인하우스', 'ASIC'),
  ] },
  { group: '2차전지·에너지', themes: [
    t('2차전지', '양극재', '음극재', '전해액', '분리막', '동박', '전구체', '2차전지 장비', '이차전지 장비', '배터리 장비', '2차전지 부품', '이차전지 부품', '배터리 부품', '전고체', '리튬메탈', '나트륨 이온'),
    t('ESS', 'ESS', '에너지저장장치', '에너지 저장 장치', '에너지저장시스템'),
    t('원전·SMR', '원자력', '원전', 'SMR', '소형모듈원자로'),
    t('전력기기', '변압기', '배전반', '차단기', '전력기기', '전력 기기', '초고압', '전력케이블', '전력 케이블'),
    t('수소·연료전지', '수소', '연료전지', '수전해'),
    t('태양광·풍력', '태양광', '풍력', '태양전지'),
    t('전기차 충전'), t('발전 기자재'),   // 낱말 없는 테마: 주요 제품으로만 정한다 (PRODUCT_RULES)
  ] },
  { group: '방산·우주·모빌리티', themes: [
    t('방산', '방산', '방위산업', '국방', '무기체계', '유도무기', '탄약'),
    t('우주·항공', '위성', '발사체', '우주항공', '우주 산업', '우주산업', '드론', 'UAM', '도심항공', '무인기', '무인 항공'),
    t('조선·해양', '조선소', '조선업', '선박', '해양플랜트', 'LNG선'),
    t('자율주행·전장', '자율주행차', '자율주행 차량', '자율주행 자동차', '라이다', 'LiDAR', 'ADAS', '전장부품', '전장 부품', '차량용 반도체'),
    t('자동차 부품'),
  ] },
  { group: '바이오·헬스', themes: [
    t('ADC·항체', 'ADC', '항체-약물 접합', '항체약물접합', '이중항체', '항체 신약', '항체신약'),
    t('세포·유전자 치료', '세포치료', '유전자치료', 'CAR-T', '줄기세포', 'mRNA', '유전자 편집', '유전자편집'),
    t('비만·대사 질환', 'GLP-1', '비만 치료', '비만치료', '대사질환', 'MASH', 'NASH'),
    t('약물 전달(DDS)', '약물전달', '약물 전달', 'DDS', 'SC 제형', '피하주사 제형'),
    t('CDMO', 'CDMO', 'CMO', '위탁개발생산', '위탁생산'),
    t('체외진단', '체외진단', '진단키트', '진단 키트', '분자진단', '면역진단'),
    t('미용 의료·톡신', '보툴리눔', '톡신', '필러', '미용 의료기기', '에스테틱', 'HIFU'),
    t('의료기기'), t('제약'),
    t('신약 개발', '신약', '혁신신약', '합성신약', '임상 1상', '임상 2상', '임상 3상', '임상1상', '임상2상', '임상3상'),
    t('디지털 헬스·의료 AI', '디지털 치료제', '디지털치료기기', '원격의료', '디지털 헬스', '디지털헬스', '의료 AI', '의료AI', '의료 인공지능', 'AI 진단', '디지털 병리', '의료영상 분석'),
  ] },
  { group: '소비재·콘텐츠', themes: [
    t('K-뷰티', '화장품', '스킨케어', '기초화장품', '색조'),
    t('K-푸드', '가공식품', '냉동식품', '라면', '간편식', 'HMR'),
    t('엔터·콘텐츠', '엔터테인먼트', '아티스트', '음반', '드라마 제작', '웹툰', '콘텐츠 제작'),
    t('패션'),
    t('게임', '게임 개발', '모바일 게임', '게임 퍼블리싱', 'MMORPG'),
  ] },
  { group: 'IT·통신', themes: [
    t('사이버 보안', '정보보안', '정보 보안', '보안 솔루션', '사이버 보안', '사이버보안'),
    t('클라우드·데이터센터', '클라우드', '데이터센터', 'SaaS', 'IDC'),
    t('핀테크·블록체인', '핀테크', '간편결제', '블록체인', '가상자산', '디지털자산'),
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

/** 흔히 다른 뜻으로도 쓰이는 낱말: 한 줄 요약에 나올 때만 친다 (바이오연료 회사의 '선박', 아무 회사의 '클라우드') */
export const WEAK_KEYWORDS = new Set(['선박', '클라우드', 'IDC', 'SaaS', '수소', '위성', '국방', '5G', '6G', '웨이퍼', '필러', '색조', '번인', 'ASIC', 'CMO', '원자력', '탄약', '후공정']);
const MAX_THEMES = 3;

/**
 * 테마 정하기 (엄격):
 * - 한 줄 사업 요약에 그 테마 낱말이 나오면 인정
 * - 아니면 사업의 개요 앞부분에 나오고, 글 전체에서 두 번 이상 나와야 인정 (흔한 낱말은 세지 않음)
 * - 회사당 최대 3개, 요약에 나온 것 → 앞부분에 많이 나온 것 순
 */
export function themesOf(hits: Record<string, [number, number]>, summary = ''): string[] {
  // 요약 자리에 '용어 설명' 표가 잡힌 경우는 요약으로 보지 않는다
  if (/용\s?어/.test(summary.slice(0, 20))) summary = '';
  const scored: { name: string; score: number }[] = [];
  for (const g of THEME_GROUPS) for (const th of g.themes) {
    const inSummary = th.keywords.some(k => pattern(k).test(summary));
    let head = 0, total = 0;
    for (const k of th.keywords) {
      const h = hits[k];
      if (!h || (WEAK_KEYWORDS.has(k) && !inSummary)) continue;
      head += h[0]; total += h[1];
    }
    if (inSummary || (head >= 1 && total >= 2)) scored.push({ name: th.name, score: (inSummary ? 1000 : 0) + head * 3 + total });
  }
  return scored.sort((x, y) => y.score - x.score).slice(0, MAX_THEMES).map(x => x.name);
}

/** 주요 제품 한 줄로 정하는 규칙 (위에서부터 먼저 맞는 것). 짧은 제품명이라 신고서 본문보다 넓게 잡아도 엉뚱한 것이 안 걸린다 */
const PRODUCT_RULES: [RegExp, string][] = [
  [/CAR-?T|유전자\s?(?:치료|전달)|줄기세포|세포\s?치료/i, '세포·유전자 치료'],
  [/ADC|이중항체|항체/, 'ADC·항체'],
  [/치료제|항암|신약|질환 치료/, '신약 개발'],
  [/체외진단|진단\s?(?:키트|시약)/, '체외진단'],
  [/의료(?:용|기기)|환자\s?감시|치료\s?챔버|엑스선|인체조직|초음파\s?영상/, '의료기기'],
  [/전문의약품|일반의약품|제네릭/, '제약'],
  [/로봇|무인지게차|산업\s?자동화|공장\s?자동화/, '로봇'],
  [/자율주행|레이더|라이다|LiDAR|전장/i, '자율주행·전장'],
  [/방산|군용|국방/, '방산'],
  [/무인항공기|드론|위성|발사체|항공기/, '우주·항공'],
  [/전기차.{0,6}충전/, '전기차 충전'],
  [/전해액|양극|음극|2차전지|이차전지|배터리/, '2차전지'],
  [/기체확산층|연료전지|수전해/, '수소·연료전지'],
  [/원전|SMR|핵융합/, '원전·SMR'],
  [/발전\s?기자재/, '발전 기자재'],
  [/ESS/, 'ESS'],
  [/반도체.{0,8}(?:테스트|검사|패키징)|테스트\s?핸들러/, '후공정·패키징'],
  [/시스템\s?반도체|주문형|Driver\s?IC/i, '팹리스·설계'],
  [/반도체.{0,14}장비/, '반도체 장비'],
  [/반도체|MOSFET/, '반도체 소재·부품'],
  [/OLED|디스플레이/, '디스플레이'],
  [/비전\s?AI|영상\s?AI|AI\s?바디캠/, 'AI 비전·영상 분석'],
  [/AI\s?데이터|데이터\s?플랫폼|예지보전|DATUMO/i, 'AI 데이터·분석'],
  [/해킹|피싱|보안/, '사이버 보안'],
  [/Cloud|클라우드/i, '클라우드·데이터센터'],
  [/송금|결제|금융\s?(?:플랫폼|상품)|모바일\s?금융/, '핀테크·블록체인'],
  [/화장품|마스크팩|스킨케어/, 'K-뷰티'],
  [/식품|음료/, 'K-푸드'],
  [/패션|의류|안경|선글라스|(?:아웃도어|전문)복/, '패션'],
  [/콘텐츠|시네마/, '엔터·콘텐츠'],
  [/자동차\s?부품|와이어링|버스바/, '자동차 부품'],
];
/** 회사 개요의 주요 제품으로 정한 테마. 맞는 것이 없으면 비운다 */
export function productTheme(products?: string): string | undefined {
  if (!products || /임대|카지노/.test(products)) return undefined;
  return PRODUCT_RULES.find(([re]) => re.test(products))?.[1];
}

/** 아직 신고서가 없거나 신고서로 테마를 못 정한 회사를 주요 제품으로 채운다 */
export function fillFromProducts(info: Record<string, { t: string[]; s?: string; b?: string }>, records: { id: string; profile?: { mainProducts?: string } }[]): Record<string, { t: string[]; s?: string; b?: string }> {
  const out = { ...info };
  for (const r of records) {
    if (out[r.id]?.t.length) continue;
    const p = r.profile?.mainProducts, th = productTheme(p);
    if (th) out[r.id] = { ...out[r.id], t: [th], b: `KIND 회사 개요의 주요 제품 '${p}'` };
  }
  return out;
}

/** 이름에 로봇이 들어가고 주요 제품도 로봇인 회사는 로봇 테마 (사용자 결정, 2026-12-29). 이름만 로봇인 회사(콘크리트 펌프카, 전자칠판)는 그대로 둔다 */
export function robotNames(info: Record<string, { t: string[]; s?: string; b?: string }>, records: { id: string; name: string; profile?: { mainProducts?: string } }[], products: Record<string, string>): Record<string, { t: string[]; s?: string; b?: string }> {
  const out = { ...info };
  for (const r of records) {
    if (!/로봇|로보/.test(r.name) || out[r.id]?.t.includes('로봇')) continue;
    const p = [products[r.name], r.profile?.mainProducts].find(x => x && /로봇|AMR|AGV/.test(x));
    if (p) out[r.id] = { ...out[r.id], t: ['로봇'], b: `회사 이름과 주요 제품 '${p}'` };
  }
  return out;
}

/** 회사별로 뺀 테마 (회사 id → 테마). 원료·소재 회사처럼 낱말만 걸린 경우 */
const REMOVED: Record<string, string[]> = {
  '00871833-20160316': ['신약 개발'],   // 에스티팜: 신약 원료의약품 CMO
  '00808086-20160822': ['신약 개발'],   // 애니젠: 펩타이드 바이오소재
};
export function removeThemes<T extends { t: string[] }>(info: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(info).map(([id, x]) => [id, REMOVED[id] ? { ...x, t: x.t.filter(t => !REMOVED[id].includes(t)) } : x]));
}

/** 한 회사는 한 테마: 가장 강한 테마(맨 앞) 하나만 남긴다 */
export function mainThemeOnly<T extends { t: string[] }>(info: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(info).map(([id, x]) => [id, { ...x, t: x.t.slice(0, 1) }]));
}

/** 테마를 정한 근거: 한 줄 요약에 나온 낱말, 사업 개요에서 센 낱말과 횟수 (많은 순 3개) */
export function themeBasis(hits: Record<string, [number, number]>, summary: string, theme: string): string {
  const th = THEME_GROUPS.flatMap(g => g.themes).find(x => x.name === theme);
  if (!th) return '';
  const inSum = th.keywords.filter(k => pattern(k).test(summary));
  const counted = th.keywords.filter(k => hits[k] && (!WEAK_KEYWORDS.has(k) || inSum.length)).sort((a, b) => hits[b][1] - hits[a][1]).slice(0, 3);
  const parts: string[] = [];
  if (inSum.length) parts.push(`한 줄 요약에 ${inSum.slice(0, 2).map(k => `'${k}'`).join(', ')}`);
  if (counted.length) {
    const head = counted.reduce((n, k) => n + hits[k][0], 0);
    parts.push(`신고서 사업 개요에 ${counted.map(k => `'${k}' ${hits[k][1]}회`).join(', ')}${head ? ` (앞부분 ${head}회)` : ''}`);
  }
  return parts.join(', ');
}

/** 대표 테마(맨 앞)에 근거 문구를 붙인다. AI 요약이 정한 테마면 그렇다고 적음 */
export function withBasis<T extends { t: string[]; s?: string }>(info: Record<string, T>,
  raw: Record<string, { h?: Record<string, [number, number]>; s?: string }>, aiThemes: Record<string, string[]>): Record<string, T & { b?: string }> {
  return Object.fromEntries(Object.entries(info).map(([id, x]) => {
    const main = x.t[0];
    if (!main) return [id, x];
    const counted = themeBasis(raw[id]?.h ?? {}, raw[id]?.s ?? '', main);
    const b = aiThemes[id]?.includes(main) ? ['AI가 증권신고서 사업 내용을 읽고 정함', counted].filter(Boolean).join(', ') : counted;
    return [id, b ? { ...x, b } : x];
  }));
}
