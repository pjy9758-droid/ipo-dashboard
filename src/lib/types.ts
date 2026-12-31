import type { Merger } from './spac-merger';
export type Market = 'KOSPI' | 'KOSDAQ' | 'KONEX';
/** 상장 트랙: 일반, 기술특례(기술평가·성장성 포함 아님), 성장성 추천, 이익미실현(테슬라), 사업모델 특례 */
export type ListingTrack = 'general' | 'tech' | 'growth' | 'unprofitable' | 'bizmodel';
export type ListingType = 'general' | 'spac' | 'reit' | 'transfer' | 'spac_merger' | 'relisting';
export type Stage =
  | 'pre_review' | 'approved' | 'filed' | 'demand_forecast'
  | 'subscription' | 'listing_scheduled' | 'listed' | 'rejected' | 'withdrawn';
export type ReviewOutcome = 'approved' | 'rejected' | 'withdrawn';

/** 기관 수요예측 신청가격 분포 (참여 건수, 가격 미제시 제외) */
export interface BidMix { above: number; top: number; within: number; bottom: number; below: number }

/** DART 공시 한 건 (기업 페이지 '최근 공시') */
export interface Disclosure { rceptNo: string; date: string; title: string; filer?: string; rm?: string }

export interface IpoRecord {
  id: string;
  name: string;
  market: Market;
  listingType: ListingType;
  corpCode?: string;
  stockCode?: string;
  dates: {
    preReviewFiled?: string; reviewResult?: string; registrationFiled?: string;
    demandForecastStart?: string; demandForecastEnd?: string;
    subscriptionStart?: string; subscriptionEnd?: string; listing?: string;
    payment?: string; refund?: string; allotmentNotice?: string;
  };
  reviewOutcome?: ReviewOutcome;
  /** 상장 트랙 (DART 신고서 본문에서 판단) */
  track?: ListingTrack;
  /** 증권신고서를 낸 뒤 공모를 철회함 (DART 철회신고서) */
  offerWithdrawn?: boolean;
  /** 심사 청구 뒤 상호를 바꾼 회사의 옛 이름 */
  formerNames?: string[];
  /** 정정신고서로 일정을 미룬 경우 바뀌기 전 일정·밴드 */
  postponed?: Postponed;
  /** 공모 철회 (철회신고서의 날짜와 제출사유), 새것부터 */
  withdrawals?: import('./withdrawal').Withdrawal[];
  offer: {
    priceBandLow?: number; priceBandHigh?: number; finalPrice?: number;
    shares?: number; amountKrw?: number; underwriters: string[];
    faceValue?: number; secondaryShares?: number;
    syndicate?: Syndicate[];
    /** 인수단 자료가 없는 회사의 인수수수료 합계(원), 투자설명서의 표에서 */
    feeKrw?: number;
    allotment?: Allotment; depositRate?: { institution?: number; retail?: number };
    /** 공모가 산정 요약표 (증권신고서) */
    valuation?: Valuation;
  };
  /** 요약재무정보 (DART 증권신고서, 백만원). 분기·반기 열이 맨 앞에 올 수 있다 */
  statements?: AnnualStatement[];
  results: { institutionalCompetition?: number; retailCompetition?: number; lockupRatio?: number; bids?: BidMix };
  /** 예비심사 청구 때 낸 최근 사업연도 실적 (KIND, 백만원) */
  financials?: Financials;
  profile?: Profile;
  prices: { firstDayClose?: number; adjOfferPrice?: number; month1?: number; month3?: number; month6?: number; year1?: number; latest?: number; latestDate?: string; /** 상장 당일 장중 가격이면 그 시각 (HH:MM) */ liveAt?: string };
  links: { dart?: string; kind?: string };
  /** 스팩합병 내용 (DART 합병 증권신고서) */
  merger?: Merger;
  /** KIND 예비심사 원문 값: 상장주선인, 심사결과 문구, 상장유형 문구 */
  preReview?: { sponsors: string[]; result?: string; type?: string };
}

/** 인수인 1곳. 금액은 원 (DART 최신 신고서 기준, 확정 후에는 확정가 기준) */
export interface Syndicate { name: string; role?: string; shares?: number; amount?: number; fee?: number }

export type SourceName = 'dart' | 'kind';
export interface Meta {
  updatedAt: string;
  sources: Record<SourceName, { ok: boolean; count: number; error?: string }>;
}

export interface Filter { markets: Market[]; types: ListingType[]; from: string; to: string }

/** 금액 단위 백만원 */
export interface Financials { industry?: string; revenue?: number; pretaxIncome?: number; netIncome?: number; equity?: number }
/** KIND 예비심사 상세의 기업 개요 */
export interface Profile {
  ceo?: string; phone?: string; homepage?: string; companyType?: string; address?: string; mainProducts?: string;
  founded?: string; employees?: number; largestHolder?: string; largestHolderPct?: number; faceValue?: number;
  auditor?: string; listingShares?: number; offerShares?: number;
}

/** 그룹별 배정. 수요예측 전에는 범위 [하한, 상한] */
export interface AllotmentGroup { pct: [number, number]; shares: [number, number] }
export interface Allotment { employee?: AllotmentGroup; institution?: AllotmentGroup; retail?: AllotmentGroup }
/** 요약재무정보 한 해 (백만원) */
export interface AnnualStatement {
  year: number; interim?: boolean;
  revenue?: number; operatingIncome?: number; netIncome?: number;
  assets?: number; currentAssets?: number; currentLiabilities?: number; liabilities?: number; capital?: number; equity?: number;
}

/** IPO 뉴스 한 건 (Google 뉴스 RSS) */
export interface NewsItem { title: string; source?: string; url: string; published: string }
/** 금융위·금감원 보도자료 (첨부 파일 링크 포함) */
export interface PressRelease { org: '금융위' | '금감원'; title: string; url: string; date: string; files: { name: string; url: string }[] }

/** 증권신고서 '공모가 산정 요약표'. 할인율은 % (작은 값, 큰 값) */
export interface Valuation { model: string; basis?: string; multiple?: number; perShare?: number; discount?: [number, number] }

export interface Postponed { demandForecastStart?: string; subscriptionStart?: string; priceBandLow?: number; priceBandHigh?: number }
