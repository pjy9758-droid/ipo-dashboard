import { describe, it, expect } from 'vitest';
import { isRegulationNews } from '@/lib/policy-filter';

describe('isRegulationNews (정책·규제 메뉴)', () => {
  it('keeps rule and policy changes', () => {
    for (const t of ['금융위, 사전수요예측·코너스톤투자자 13일 시행', '거래소, 코스닥 상장폐지 요건 강화', '거래소, 기술특례 상장 심사 기준 손본다',
      '금융위, 공모주 의무보유확약 확대', "상장폐지 기준 강화에 '매출 부풀리기' 경고…금감원, 감리주기 단축 추진", '금융당국, IPO 주관사 책임 강화 방안 발표'])
      expect(isRegulationNews(t), t).toBe(true);
  });
  it('drops single cases: approvals, lawsuits, enforcement round-ups, ceremonies, statistics', () => {
    for (const t of ['거래소, 바이다·비앤비코리아 코스닥 상장예심 승인', "상장폐지 피하려 매출 '뻥튀기'…금감원, 회계부정 4건 공개",
      "'시총미달 퇴출' 원풍물산·수성웹툰, 거래소 상대 상장폐지 무효 소송 제기", '아직 어색한 주주보호 공시…금감원, 합병·상폐 증권신고서 83% 정정요구',
      '한국거래소,미라셀(주) 코넥스시장 상장기념식 개최', "거래소, 파두 상장 전 '두 달 매출 1600만원' 자료 받았다", '금감원, 보험사 건전성 점검'])
      expect(isRegulationNews(t), t).toBe(false);
  });
});

import { isPolicyNews } from '@/lib/policy-filter';
import { POLICY_QUERIES } from '../../collector/sources/news';
describe('정책 뉴스 범위 넓히기', () => {
  it('keeps rule changes even when the headline names no regulator, or names the government, the National Assembly or KOFIA', () => {
    for (const t of ['공모주 의무보유확약 제도 개편 추진', 'IPO 수요예측 제도 손본다', '기술특례상장 요건 완화 방안 나온다', '정부, 중복상장 규제 로드맵 발표',
      '국회, 상장폐지 요건 강화 법안 발의', '금투협, IPO 주관사 가이드라인 개정', '코스닥시장본부, 기술특례 상장 심사 기준 개선', '자본시장법 개정안, 공모주 배정 방식 바꾼다'])
      expect(isPolicyNews(t), t).toBe(true);
    for (const t of ['공모주 의무보유확약 제도 개편 추진', '정부, 중복상장 규제 로드맵 발표', '국회, 상장폐지 요건 강화 법안 발의'])
      expect(isRegulationNews(t), t).toBe(true);
  });
  it('still drops single deals and non-IPO listings', () => {
    for (const t of ['엔키화이트햇 공모가 상단 확정', '데스틴파워 수요예측 흥행', '비트코인 ETF 상장 규정 개정', '공모펀드 제도 개선 추진', '회사채 수요예측 제도 개편'])
      expect(isPolicyNews(t), t).toBe(false);
  });
  it('searches with several queries, each limited to the past year', () => {
    expect(POLICY_QUERIES.length).toBeGreaterThanOrEqual(5);
    for (const q of POLICY_QUERIES) expect(q).toContain('when:365d');
  });
});

describe('정책 뉴스에 일반 IPO 기사가 끼지 않는다', () => {
  it('drops company stories even when they mention 규제, 추진, 개선 or a regulator', () => {
    for (const t of ["오픈AI, 내년 상반기 상장 추진…'몸값 1조달러' IPO 험로 예고", '덕산일렉테라, 중복상장 추진…북미 사업 확장·모자회사 동반 성장 셈법 [IPO 엑스레이]', "오픈AI, 2월말 IPO 서류 공개 논의…\"'마통' 확대는 차질\"",
      '원프레딕트 상장심사 돌입… 저조한 수익성 개선 과제[IPO 엑스레이]', '딥시크, IPO로 美규제 돌파…‘中 최고 몸값’ 2500억弗 도전', 'SK에코플랜트 4년 만에 IPO 접는다…중복상장 규제 강화에 SK 완전자회사로',
      '[단독] 중복상장 규제 역풍…한화첨단소재 판다 [시그널]', '[IPO챗] 항공 복합재 기업 ANH스트럭쳐 "수주 확대로 수익성 개선"', '거래소, 데스틴파워 코스닥 상장 승인…22일부터 거래',
      "[리포트 브리핑]채비, 'IPO 주관사 업데이트: 급속충전 운영, 수익성 개선' Not Rated - 하나증권", '[특징주] 한국거래소 상장폐지 기준 완화 여파…형지엘리트·SG글로벌 上', '중복상장 규제에… 구다이글로벌 자회사, 일본 IPO 무산위기',
      '[단독] 투자금 상환 미루는 LS MnM, 중복상장 규제 딛고 IPO 시동거나 [시그널]', '두나무, 특금법 규제 변수 낮아져…네이버 결합·IPO 추진 탄력', '임팩티브AI, 강남제비스코 AI 수요예측 프로젝트서 예측 오차 지표 약 15% 개선', '중복상장 규제 후폭풍…1.5조 국제소송 당한 카카오'])
      expect(isPolicyNews(t), t).toBe(false);
  });
  it('still keeps rule changes', () => {
    for (const t of ['한국거래소, 상장폐지 규정 완화…잣대는 세전이익', '코너스톤·사전수요예측 본격 도입…자본시장법 시행령 의결', '거래소, 기술특례상장 평가 개편안 가닥…연내 확정 예정', '금감원, 증권신고서 심사 차등화…반복 부실 정정은 DART 공개',
      '주주 동의없는 자회사 중복상장 금지…與 자본시장법 개정 추진', '금융위, 중복상장·유상증자 때 주주보호 공시 강화', '거래소, 시총 미달 따른 상장폐지 당분간 유예', "[단독] IPO 단타 막힌다…‘코너스톤제도’ 정무위 소위 통과"])
      expect(isPolicyNews(t), t).toBe(true);
  });
});

import { onePerTopic } from '@/lib/policy-filter';
describe('같은 제도를 다룬 비슷한 기사는 하나만', () => {
  const n = (published: string, title: string) => ({ title, url: title, source: 's', published });
  it('keeps one article per rule per week, preferring the one that states what happened', () => {
    const got = onePerTopic([
      n('2026-11-12', '코너스톤·사전수요예측 시행 임박…IPO 주관사, 기관 확보 경쟁 본격화'), n('2026-11-12', '장기투자 부담에 기관도 시큰둥...코너스톤 도입 앞두고 실효성 의문'),
      n('2026-11-05', '금융위, 중복상장·유상증자 때 주주보호 공시 강화'), n('2026-11-05', "새내기주 '따상 찍고 급락' 사라질까…코너스톤 제도 13일 시행"),
      n('2026-11-03', "'공모주 잔혹사' 막는 코너스톤 제도 오는 13일부터 시행"), n('2026-11-03', "'공모주 단타' 줄일 코너스톤 13일 도입…공모주 사전배정 허용"),
      n('2026-11-03', '코너스톤·사전수요예측 본격 도입…자본시장법 시행령 의결'), n('2026-07-30', '금융위, 코너스톤투자자 제도 도입 위한 자본시장법 하위법규 개정예고')]);
    expect(got.map(x => x.title)).toEqual(['코너스톤·사전수요예측 시행 임박…IPO 주관사, 기관 확보 경쟁 본격화', '금융위, 중복상장·유상증자 때 주주보호 공시 강화',
      '코너스톤·사전수요예측 본격 도입…자본시장법 시행령 의결', '금융위, 코너스톤투자자 제도 도입 위한 자본시장법 하위법규 개정예고']);
  });
  it('different rules in the same week all stay', () => {
    const xs = [n('2026-11-29', '거래소, 상장폐지 규정 손질'), n('2026-11-28', '거래소, 기술특례상장 평가 개편안 확정'), n('2026-11-27', '금융위, 중복상장 가이드라인 개정')];
    expect(onePerTopic(xs)).toEqual(xs);
  });
});

import { isIpoTopic } from '@/lib/policy-filter';
describe('공모와 상관없는 수요예측과 다시 퍼 온 기사', () => {
  it('drops 수요예측 that means forecasting demand for goods or water', () => {
    for (const t of ['부산항만공사, 신항 웅동하수처리수 살수차 용수로 재활용… AI 수요예측 도입', '임팩티브AI, 수요예측 솔루션 ‘딥플로우 포어캐스트’ 개편', '농식품부, 쌀 수요예측 제도 개선 추진', '코스닥 상장사 임팩티브, AI 수요예측 시스템 도입']) {
      expect(isPolicyNews(t), t).toBe(false); expect(isIpoTopic(t), t).toBe(false);
    }
  });
  it('keeps 수요예측 of an offering', () => {
    for (const t of ['코너스톤·사전수요예측 본격 도입…자본시장법 시행령 의결', '금투협, 수요예측 참여 요건 강화', 'IPO 수요예측 제도 개편안 발표', '금융위, 기관 수요예측 허수 청약 규제 도입']) expect(isPolicyNews(t), t).toBe(true);
  });
  it('drops share pages that carry an old article under a new date', () => { expect(isPolicyNews('IPO 공모주 ‘단타’ 차단, 코너스톤 제도 13일부터 시행｜퍼가기')).toBe(false); expect(isPolicyNews('IPO 공모주 ‘단타’ 차단, 코너스톤 제도 13일부터 시행')).toBe(true); });
});
