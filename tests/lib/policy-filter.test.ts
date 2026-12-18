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
