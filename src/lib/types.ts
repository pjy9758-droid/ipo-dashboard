export type Market = 'KOSPI' | 'KOSDAQ' | 'KONEX';
export type ListingType = 'general' | 'spac' | 'reit' | 'transfer' | 'spac_merger';
export type Stage =
  | 'pre_review' | 'approved' | 'filed' | 'demand_forecast'
  | 'subscription' | 'listing_scheduled' | 'listed' | 'rejected' | 'withdrawn';
export type ReviewOutcome = 'approved' | 'rejected' | 'withdrawn';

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
  };
  reviewOutcome?: ReviewOutcome;
  offer: {
    priceBandLow?: number; priceBandHigh?: number; finalPrice?: number;
    shares?: number; amountKrw?: number; underwriters: string[];
  };
  results: { institutionalCompetition?: number; retailCompetition?: number; lockupRatio?: number };
  /** 예비심사 청구 때 낸 최근 사업연도 실적 (KIND, 백만원) */
  financials?: Financials;
  prices: { firstDayClose?: number; month1?: number; month3?: number; month6?: number; year1?: number; latest?: number; latestDate?: string };
  links: { dart?: string; kind?: string };
  /** KIND 예비심사 원문 값: 상장주선인, 심사결과 문구, 상장유형 문구 */
  preReview?: { sponsors: string[]; result?: string; type?: string };
}

export type SourceName = 'dart' | 'kind';
export interface Meta {
  updatedAt: string;
  sources: Record<SourceName, { ok: boolean; count: number; error?: string }>;
}

export interface Filter { markets: Market[]; types: ListingType[]; from: string; to: string }

/** 금액 단위 백만원 */
export interface Financials { industry?: string; revenue?: number; pretaxIncome?: number; netIncome?: number; equity?: number }
