import type { Filter, IpoRecord, Market, Stage } from './types';
import { currentStage } from './stage';
import { addMonths, daysBetween } from './dates';
import { returnOf } from './format';

/** 기간 판단에 쓰는 기준일: 예비심사 청구일 → 신고서 제출일 → 상장일 순. */
export function anchorDate(r: IpoRecord): string | undefined {
  return r.dates.preReviewFiled ?? r.dates.registrationFiled ?? r.dates.listing;
}

export function applyFilter(records: IpoRecord[], f: Filter): IpoRecord[] {
  return records.filter((r) => {
    if (!f.markets.includes(r.market) || !f.types.includes(r.listingType)) return false;
    const a = anchorDate(r);
    return a !== undefined && a >= f.from && a <= f.to;
  });
}

const STAGES: Stage[] = ['pre_review', 'approved', 'filed', 'demand_forecast', 'subscription', 'listing_scheduled', 'listed', 'rejected', 'withdrawn'];

/** 파이프라인에 넣을 단계. 심사 승인은 올해 결과가 나온 곳만 (승인 후 공모를 안 한 과거 기업이 쌓이지 않게) */
export function pipelineStage(r: IpoRecord, today: string): Stage | undefined {
  const st = currentStage(r, today);
  // 오늘 상장하는 회사는 하루 동안 '상장 예정'에 둔다 (이번 주 일정·첫 상장 날짜와 맞추려고)
  if (st === 'listed' && r.dates.listing === today) return 'listing_scheduled';
  // 심사 승인: 승인 효력(6개월)이 남은 것만 ('공모 대기' 탭과 같은 기준, 다른 칸처럼 '지금' 기준)
  return st === 'approved' && !(r.dates.reviewResult && addMonths(r.dates.reviewResult, 6) >= today) ? undefined : st;
}

export function pipelineCounts(records: IpoRecord[], today: string): Record<Stage, number> {
  const out = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  for (const r of records) {
    const st = pipelineStage(r, today);
    if (st) out[st]++;
  }
  return out;
}

export function monthlyFilingsAndApprovals(records: IpoRecord[]): { month: string; market: Market; filed: number; approved: number }[] {
  const map = new Map<string, { month: string; market: Market; filed: number; approved: number }>();
  const row = (month: string, market: Market) => {
    const k = `${month}|${market}`;
    if (!map.has(k)) map.set(k, { month, market, filed: 0, approved: 0 });
    return map.get(k)!;
  };
  for (const r of records) {
    if (r.dates.preReviewFiled) row(r.dates.preReviewFiled.slice(0, 7), r.market).filed++;
    if (r.reviewOutcome === 'approved' && r.dates.reviewResult) row(r.dates.reviewResult.slice(0, 7), r.market).approved++;
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month) || a.market.localeCompare(b.market));
}

const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const defined = <T>(xs: (T | undefined)[]): T[] => xs.filter((x): x is T => x !== undefined);

export function avgReviewDays(records: IpoRecord[]): number | null {
  return mean(records.filter((r) => r.dates.preReviewFiled && r.dates.reviewResult)
    .map((r) => daysBetween(r.dates.preReviewFiled!, r.dates.reviewResult!)));
}

export function outcomeRates(records: IpoRecord[]): { approved: number; rejected: number; withdrawn: number } {
  const decided = records.filter((r) => r.reviewOutcome);
  const n = decided.length || 1;
  const count = (o: string) => decided.filter((r) => r.reviewOutcome === o).length / n;
  return { approved: count('approved'), rejected: count('rejected'), withdrawn: count('withdrawn') };
}

export function avgInstitutionalCompetition(records: IpoRecord[]): number | null {
  return mean(defined(records.map((r) => r.results.institutionalCompetition)));
}

export function medianInstitutionalCompetition(records: IpoRecord[]): number | null {
  const xs = defined(records.map((r) => r.results.institutionalCompetition)).sort((a, b) => a - b);
  if (!xs.length) return null;
  const m = xs.length >> 1;
  return xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2;
}

export function aboveBandRatio(records: IpoRecord[]): number | null {
  const xs = records.filter((r) => r.offer.finalPrice !== undefined && r.offer.priceBandHigh !== undefined);
  return xs.length ? xs.filter((r) => r.offer.finalPrice! >= r.offer.priceBandHigh!).length / xs.length : null;
}

export function totalOfferAmount(records: IpoRecord[]): number {
  return defined(records.map((r) => r.offer.amountKrw)).reduce((a, b) => a + b, 0);
}

export function avgFirstDayReturn(records: IpoRecord[]): number | null {
  return mean(defined(records.map((r) => returnOf(r, r.prices.firstDayClose))));
}

/** 분할·재상장은 공모가 없는 상장이라 IPO 통계·주관사 순위에서 뺀다 */
export function withoutRelisting(records: IpoRecord[]): IpoRecord[] {
  return records.filter(r => r.listingType !== 'relisting');
}
