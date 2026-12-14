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
export interface KindPriceResult { name: string; listing: string; firstDayClose?: number }

/** DART 증권신고서(지분증권) 주요정보 */
export interface DartOffering {
  corpCode: string; name: string; rceptNo: string; registrationFiled: string;
  priceBandLow?: number; priceBandHigh?: number; shares?: number; underwriters: string[];
  bandRceptNo?: string;         // 밴드를 읽은 문서 (다시 받지 않기 위한 표시)
  docMissing?: boolean;          // 원문을 못 받음: 다음 수집 때 다시 받는다
}

/** DART 공시 원문에서 뽑은 수요예측·청약 결과 */
export interface DartDemandResult {
  corpCode: string; name: string; rceptNo: string; filed: string;
  institutionalCompetition?: number; lockupRatio?: number; retailCompetition?: number;
}
