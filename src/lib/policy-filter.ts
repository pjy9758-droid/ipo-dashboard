/** 정책·규제 기사 고르기. 수집할 때와 화면에 낼 때 같은 규칙을 쓴다 (예전에 모은 기사도 걸러지도록) */
const REGULATOR = /금융위|금감원|금융당국|금융감독원|금융위원회|거래소/;
/** 기업 상장(IPO)에만 쓰는 말. 그냥 '상장'은 코인·ETF 상장에도 쓰여서 '상장 전/심사/폐지'처럼 붙은 말만 센다 */
const POLICY_TOPIC = /IPO|공모(주|가|청약|기업|시장)|기업공개|중복상장|분할상장|재상장|증권신고서|수요예측|코너스톤|청약|주관사|기술특례|스팩|예비심사|상장\s*(심사|예비|전|후|폐지|요건|주선|과정|당시|기념)|(신규|코스닥|코스피|유가증권)\s*상장(?!사|회사|기업)/;
/** 코인 거래소·ETF·채권 상장 같은 IPO가 아닌 '상장' 기사 */
const NOT_IPO = /공모전|공모펀드|코인|가상자산|디지털자산|암호화폐|업비트|빗썸|거래소\s*지분|ETF|ETN|회사채|채권|선물|토큰/;
export function isPolicyNews(title: string): boolean {
  return REGULATOR.test(title) && POLICY_TOPIC.test(title) && !NOT_IPO.test(title);
}
/** 기관이 낸 자료(보도자료)라 기관 이름이 제목에 없어도 되는 경우 */
export function isIpoTopic(title: string): boolean {
  return POLICY_TOPIC.test(title) && !NOT_IPO.test(title);
}
/** 정책·규제 메뉴: 제도·규정이 바뀌거나 바뀔 예정인 기사만. 개별 회사 승인·소송·적발 사례·행사·통계 기사는 뺀다 */
const RULE = /제도|규정|규칙|개정|개선|강화|완화|확대|축소|도입|시행|추진|개편|손본다|손질|가이드|기준|요건|규제|방안|정책|법안|입법|의무화|로드맵|폐지한다|바꾼다/;
const CASE = /승인|미승인|소송|건\s*공개|적발|기념식|자료\s*받|정정요구|\d+%|점검|제재|과징금|검찰|고발/;
export function isRegulationNews(title: string): boolean {
  return isPolicyNews(title) && RULE.test(title) && !CASE.test(title);
}
