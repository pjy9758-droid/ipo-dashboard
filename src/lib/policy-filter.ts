/** 정책·규제 기사 고르기. 수집할 때와 화면에 낼 때 같은 규칙을 쓴다 (예전에 모은 기사도 걸러지도록) */
/** 기업 상장(IPO)에만 쓰는 말. 그냥 '상장'은 코인·ETF 상장에도 쓰여서 '상장 전/심사/폐지'처럼 붙은 말만 센다 */
const POLICY_TOPIC = /IPO|공모(주|가|청약|기업|시장)|기업공개|중복상장|분할상장|재상장|증권신고서|수요예측|코너스톤|청약|주관사|기술특례|스팩|예비심사|상장\s*(심사|예비|전|후|폐지|요건|주선|과정|당시|기념)|(신규|코스닥|코스피|유가증권)\s*상장(?!사|회사|기업)/;
/** 코인 거래소·ETF·채권 상장 같은 IPO가 아닌 '상장' 기사 */
const NOT_IPO = /공모전|공모펀드|코인|가상자산|디지털자산|암호화폐|업비트|빗썸|거래소\s*지분|ETF|ETN|회사채|채권|선물|토큰/;
/** 정책·규제 메뉴: 제도·규정이 바뀌거나 바뀔 예정인 기사만. 개별 회사 승인·소송·적발 사례·행사·통계 기사는 뺀다 */
const RULE = /제도|규정|규칙|개정|개선|강화|완화|확대|축소|도입|시행|추진|개편|손본다|손질|가이드|기준|요건|규제|방안|정책|법안|입법|의무화|로드맵|유예|폐지한다|바꾼다/;
/** 제도 자체를 가리키는 말. '추진·개선·확대'처럼 회사 기사에도 흔한 말은 세지 않는다 */
const SUBJECT = /중복상장|코너스톤|수요예측|의무보유|보호예수|확약|기술특례|상장폐지|증권신고서|주관사|자본시장법|공모주|공모가|청약|상장\s?(?:요건|규정|심사|제도|기준)|IPO\s?(?:제도|규제|시장|단타|주관)|스팩/;
const CHANGE = /제도|규정|개정|개편|완화|강화|도입|시행|의무화|요건|손질|손본|입법|법안|발의|가이드|로드맵|유예|차등|패스트트랙|금지|통과|방안/;
/** 제목 맨 앞에 기관 이름이 오면 '확대·개선'처럼 약한 말도 제도 변경으로 본다 */
const BY_REGULATOR = /^(?:\[[^\]]*\]\s*)?(?:금융위|금감원|금융당국|금융감독원|금융위원회|한국거래소|거래소|코스닥시장본부|정부|국회|금투협|금융투자협회).*(?:확대|개선|추진|기준|규제|보완|책임)/;
/** 회사 한 곳의 상장·주가·소송 이야기, 증시 코너 기사 */
const COMPANY_STORY = /엑스레이|IPO\s?챗|시그널|특징주|리포트|\[[^\]]*\sIPO\]|몸값|수익성|접는다|판다|무산|돌입|돌파|시동|탄력|철회|소송|제재|승인|반토막|광고|급락주|上$|행사|세미나|표창|실종|피해|좌담/;
/** '수요예측'은 물건·물·전력이 얼마나 쓰일지 내다본다는 뜻으로도 흔하다. 공모 이야기라는 다른 단서가 있을 때만 센다 */
const OFFERING = /IPO|공모|상장(?!사)|코너스톤|주관사|증권|청약|기관|의무보유|확약|금융위|금감원|금투협|금융투자협회|금융당국|거래소/;
const otherForecast = (t: string) => /수요\s?예측/.test(t) && (/(?:AI|인공지능)[^,…·]{0,6}수요\s?예측|수요\s?예측\s?(?:솔루션|시스템|모델|프로젝트)/.test(t) || !OFFERING.test(t));
/** 언론사의 '퍼가기' 페이지: 지난 기사가 새 날짜로 다시 잡힌다 */
const REPOST = /[|｜]\s*퍼가기\s*$/;
const offTopic = (t: string) => NOT_IPO.test(t) || otherForecast(t) || REPOST.test(t);
/** 정책 기사: 제도 이름과 '바뀐다'는 말이 함께 있고, 회사 한 곳의 이야기가 아닌 것 (기관 이름은 없어도 된다) */
export function isPolicyNews(title: string): boolean {
  return POLICY_TOPIC.test(title) && !offTopic(title) && SUBJECT.test(title) && (CHANGE.test(title) || BY_REGULATOR.test(title)) && !COMPANY_STORY.test(title);
}
/** 기관이 낸 자료(보도자료)라 기관 이름이 제목에 없어도 되는 경우 */
export function isIpoTopic(title: string): boolean {
  return POLICY_TOPIC.test(title) && !offTopic(title);
}
const CASE = /승인|미승인|소송|건\s*공개|적발|기념식|자료\s*받|정정요구|\d+%|점검|제재|과징금|검찰|고발/;
export function isRegulationNews(title: string): boolean {
  return isPolicyNews(title) && RULE.test(title) && !CASE.test(title);
}

/** 기사가 다루는 제도. 앞에서부터 처음 맞는 것 (코너스톤 기사에는 공모주·주관사도 흔히 나온다) */
const TOPICS = [/코너스톤|사전\s?수요/, /중복상장/, /상장폐지|상폐|퇴출/, /기술특례/, /증권신고서/, /의무보유|보호예수|확약/, /공모주|청약|공모가/];
/** 무엇이 정해졌는지 적은 제목은 앞세우고, 전망·물음·반응 기사는 뒤로 */
const factScore = (t: string) => (/의결|통과|개정|예고|발의|확정|유예/.test(t) ? 3 : 0) + (/^(?:\[[^\]]*\]\s*)?(?:금융위|금감원|한국거래소|거래소|국회)/.test(t) ? 2 : 0) + (/완화|강화|시행/.test(t) ? 1 : 0)
  - (/\?|까…|까\.|의문|우려|도마|논란|시큰둥|목소리|여파|혼선|고심/.test(t) ? 3 : 0);
/** 같은 제도를 다룬 기사는 1주일에 하나만 남긴다. 받은 순서(최신순)를 지킨다 */
export function onePerTopic<T extends { title: string; published: string }>(items: T[]): T[] {
  const day = (x: T) => Date.parse(x.published.slice(0, 10)) / 86400000;
  const groups: { topic: number; last: number; best: T }[] = [];
  const out = new Set<T>();
  for (const x of [...items].sort((a, b) => b.published.localeCompare(a.published, 'ko'))) {
    const topic = TOPICS.findIndex(re => re.test(x.title));
    const g = topic < 0 ? undefined : groups.find(o => o.topic === topic && o.last - day(x) <= 7);
    if (!g) { groups.push({ topic, last: day(x), best: x }); continue; }
    if (factScore(x.title) > factScore(g.best.title)) g.best = x;
  }
  for (const g of groups) out.add(g.best);
  return items.filter(x => out.has(x));
}
