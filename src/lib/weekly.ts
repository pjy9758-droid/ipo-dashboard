import type { IpoRecord } from './types';
import { addDays } from './dates';
import { returnOf } from './format';
import { medianInstitutionalCompetition } from './stats';
import { calendarEvents, type CalEvent } from './calendar';

/** 그 주의 월요일 (월~일) */
export function weekStartOf(d: string): string {
  const dow = new Date(`${d}T00:00:00Z`).getUTCDay();   // 0=일
  return addDays(d, -((dow + 6) % 7));
}

export interface WeeklyReport {
  start: string; end: string;
  /** 수요예측·청약은 그 주에 끝난 것, 나머지는 그 주에 일어난 것 */
  demand: IpoRecord[]; subscription: IpoRecord[]; listed: IpoRecord[];
  filed: IpoRecord[]; preReview: IpoRecord[]; results: IpoRecord[];
  /** 다음 주에 시작하는 수요예측·청약·상장 */
  next: CalEvent[];
  summary: { listed: number; avgFirstDay: number | null; demand: number; medianInst: number | null; preReview: number; approved: number; rejected: number; withdrawn: number; filed: number };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function weeklyReport(records: IpoRecord[], start: string): WeeklyReport {
  const end = addDays(start, 6);
  const inWeek = (d?: string) => !!d && d >= start && d <= end;
  const by = (f: (r: IpoRecord) => string | undefined) => records.filter(r => inWeek(f(r))).sort((a, b) => f(a)!.localeCompare(f(b)!) || a.name.localeCompare(b.name));
  const demand = by(r => r.dates.demandForecastEnd ?? r.dates.demandForecastStart);
  const subscription = by(r => r.dates.subscriptionEnd ?? r.dates.subscriptionStart);
  const listed = by(r => r.dates.listing);
  const filed = by(r => r.dates.registrationFiled);
  const preReview = by(r => r.dates.preReviewFiled);
  const results = by(r => (r.reviewOutcome ? r.dates.reviewResult : undefined));
  const ns = addDays(start, 7), ne = addDays(start, 13);
  const next = calendarEvents(records).filter(e => (e.kind === 'demand' || e.kind === 'subscription' || e.kind === 'listing') && e.start >= ns && e.start <= ne)
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
  const gen = (rs: IpoRecord[]) => rs.filter(r => r.listingType === 'general');
  const count = (o: string) => results.filter(r => r.reviewOutcome === o).length;
  return {
    start, end, demand, subscription, listed, filed, preReview, results, next,
    summary: {
      listed: listed.length,
      avgFirstDay: mean(gen(listed).map(r => returnOf(r, r.prices.firstDayClose)).filter((x): x is number => x != null && Number.isFinite(x))),
      demand: demand.length, medianInst: gen(demand).length ? medianInstitutionalCompetition(gen(demand)) : null,
      preReview: preReview.length, approved: count('approved'), rejected: count('rejected'), withdrawn: count('withdrawn'), filed: filed.length,
    },
  };
}
