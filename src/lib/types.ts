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
  prices: { firstDayClose?: number };
  links: { dart?: string; kind?: string };
}

export type SourceName = 'dart' | 'krx' | 'kind';
export interface Meta {
  updatedAt: string;
  sources: Record<SourceName, { ok: boolean; count: number; error?: string }>;
}

export interface Filter { markets: Market[]; types: ListingType[]; from: string; to: string }
