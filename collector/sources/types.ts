import type { Market, ReviewOutcome } from '../../src/lib/types';

/** KIND 상장예비심사기업 목록 한 행 */
export interface KindPreReview {
  name: string; market: Market; preReviewFiled: string;
  reviewResult?: string; outcome?: ReviewOutcome;
  resultRaw?: string;           // 심사결과 원문: 청구서 접수, 심사 승인, 공모 철회 …
  typeHint?: string;            // 상장유형 원문: 신규상장, 이전상장, 재상장, 스팩 존속합병, 스팩 소멸합병
  underwriters: string[]; kindUrl?: string;
}

/** KIND 공모기업 목록 한 행 (일정, 확정공모가, 공모금액, 상장예정일) */
export interface KindOffering {
  name: string; market?: Market; registrationFiled: string;
  demandForecastStart?: string; demandForecastEnd?: string;
  subscriptionStart?: string; subscriptionEnd?: string;
  finalPrice?: number; amountKrw?: number; listing?: string; underwriters: string[];
}

/** KIND 공모가 대비 주가 한 행 */
export interface KindPriceResult {
  name: string; listing: string; firstDayClose?: number;
  /** KIND '(수정) 공모가': 상장 뒤 분할·병합에 맞춰 고친 공모가. 공모가와 다를 때만 */
  adjOfferPrice?: number;
  /** 종목코드 (KIND 회사코드 5자리 + '0'). DART 회사번호를 찾는 데 쓴다 */
  stockCode?: string;
  month1?: number; month3?: number; month6?: number; year1?: number;
  /** 최근거래일 종가와 그 날짜 */
  latest?: number; latestDate?: string;
}

/** DART 증권신고서(지분증권) 주요정보 */
export interface DartOffering {
  corpCode: string; name: string; rceptNo: string; registrationFiled: string;
  priceBandLow?: number; priceBandHigh?: number; shares?: number; underwriters: string[];
  bandRceptNo?: string;         // 밴드를 읽은 문서 (다시 받지 않기 위한 표시)
  v?: number;                   // 상세 항목 버전 (낮으면 다시 받는다)
  estkV?: number; valFix?: number;              // 밸류에이션 빈칸을 처음 신고서로 보충해 본 버전 (한 번만)
  faceValue?: number; paymentDate?: string; allotmentNoticeDate?: string; refundDate?: string;
  subscriptionStart?: string; subscriptionEnd?: string; demandForecastStart?: string; demandForecastEnd?: string;
  syndicate?: import('../../src/lib/types').Syndicate[];
  secondaryShares?: number;
  allotment?: import('../../src/lib/types').Allotment;
  depositRate?: { institution?: number; retail?: number };
  statements?: import('../../src/lib/types').AnnualStatement[];
  track?: import('../../src/lib/types').ListingTrack;
  valuation?: import('../../src/lib/types').Valuation;
  docMissing?: boolean;
  postponed?: import('../../src/lib/types').Postponed;
  withdrawn?: boolean;            // 철회신고서를 냄          // 원문을 못 받음: 다음 수집 때 다시 받는다
}

/** DART 공시 원문에서 뽑은 수요예측·청약 결과 */
export interface DartDemandResult {
  corpCode: string; name: string; rceptNo: string; filed: string;
  institutionalCompetition?: number; lockupRatio?: number; retailCompetition?: number;
  bids?: import('../../src/lib/types').BidMix;
  finalPrice?: number;
  resFix?: number;                // 이 결과를 읽은 규칙의 판
}

/** KIND 예비심사 상세의 최근 사업연도 실적. 금액 단위는 백만원 */
export type KindFinancials = import('../../src/lib/types').Financials & import('../../src/lib/types').Profile;
