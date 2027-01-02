/** 화면이 읽는 자료마다 무엇으로 확인하는지 적는다. 새 자료를 화면에 넣으면 여기에 적어야 시험을 통과한다 (tests/collector/data-checks.test.ts).
 *  check: 매일 도는 교차검증의 검사 이름, source: 만들 때 원문과 맞춰 보는 방법, none: 확인할 값이 없는 까닭 */
export type Check = { check: string } | { source: string } | { none: string };
export const CHECKS: Record<string, Check> = {
  'ipo.json': { check: 'crossCheck, checkValues, checkDemand, checkRetail, checkFinancials, checkSyndicate, checkValuation, checkBids' },
  'final-terms.json': { check: 'checkDemand, checkRetail' }, 'valuations.json': { check: 'checkValuation' }, 'offer-fees.json': { check: 'checkFees' }, 'float.json': { check: 'checkFloat' }, 'offer-split.json': { check: 'checkFloat' },
  'long-prices.json': { check: 'checkPrices' }, 'syndicates.json': { check: 'checkSyndicate' }, 'annual-fin.json': { check: 'checkFinancials' }, 'estimates.json': { check: 'checkEstimates' }, 'holdings.json': { check: 'checkHoldings' }, 'spac-mergers.json': { check: 'checkMergers' },
  'tech-grades.json': { source: '신고서에 적힌 등급과 평가기관만 정규식으로 읽는다. 대목이 없으면 비운다' }, 'track-basis.json': { source: '신고서의 상장 요건 문장을 그대로 옮긴다' }, 'withdrawals.json': { source: '철회신고서의 문장을 그대로 옮긴다' },
  'ai-briefs.json': { source: '원문에 없는 숫자가 든 문장을 뺀다 (number-check)' }, 'ai-peers.json': { source: '원문에 없는 숫자가 든 문장을 뺀다 (number-check)' }, 'business.json': { source: '근거 구절과 숫자가 모두 원문에 있는 것만 싣는다 (checkBiz)' }, 'listing-issues.json': { source: '증권신고서에 근거 문장이 그대로 있을 때만 싣는다' },
  'risks.json': { source: '신고서의 소제목과 문장을 그대로 옮긴다' }, 'themes.json': { source: '테마는 판단이라 숫자가 없고, 근거 문장을 함께 둔다' }, 'history.json': { source: '신고서의 연혁 표를 그대로 옮긴다' },
  'now-fin.json': { source: 'DART 주요계정을 그대로 쓴다. 외화면 배수를 셈하지 않는다' },
  'live-prices.json': { none: '장중 값이라 다음 수집에서 종가로 바뀐다' }, 'held.json': { none: '교차검증의 결과' }, 'meta.json': { none: '수집 시각' }, 'corp-list.json': { none: '거래소 목록 그대로' }, 'index.json': { none: '거래소 지수 그대로' }, 'industry.json': { none: 'DART 업종코드 그대로' },
  'news.json': { none: '기사 제목과 링크' }, 'company-news.json': { none: '기사 제목과 링크' }, 'news-links.json': { none: '기사 링크' }, 'press.json': { none: '보도자료 제목과 링크' }, 'policy-news.json': { none: '기사 제목과 링크' }, 'disclosures.json': { none: '공시 제목과 링크' }, 'disclosure-index.json': { none: '공시 수' }, 'schedule-changes.json': { none: '앞 수집과 견준 일정' },
};
/** 한꺼번에 줄면 앞 자료로 되돌릴 파일 (collector/bulk.ts) */
export const BULK = ['raw.json', ...Object.entries(CHECKS).filter(([, c]) => !('none' in c)).map(([f]) => f)];
