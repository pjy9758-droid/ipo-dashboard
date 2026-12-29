import type { IpoRecord } from './types';
import { daysBetween, openYear } from './dates';

const median = (a: number[]) => { const x = [...a].sort((p, q) => p - q), m = Math.floor(x.length / 2); return x.length ? (x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2) : undefined; };

/** 청약 시작일의 달마다 회사 (빠른 순). 공모를 거둔 곳은 뺀다 */
export function subscriptionMonths(records: IpoRecord[]): Map<string, IpoRecord[]> {
  const by = new Map<string, IpoRecord[]>();
  for (const r of records.filter(r => r.dates.subscriptionStart && r.reviewOutcome !== 'withdrawn' && !r.offerWithdrawn).sort((a, b) => a.dates.subscriptionStart!.localeCompare(b.dates.subscriptionStart!, 'ko') || a.name.localeCompare(b.name, 'ko'))) {
    const m = r.dates.subscriptionStart!.slice(0, 7);
    by.set(m, [...(by.get(m) ?? []), r]);
  }
  return by;
}

export interface GuideStats { year: number; listed: number; below: number; twoDays: number; withDays: number; refundMin?: number; refundMax?: number; medianRetail?: number }
/** 올해(3월까지는 작년) 상장한 일반 기업에서 센 숫자: 첫날 공모가 아래로 끝난 곳, 청약 이틀, 청약 마감부터 환불(없으면 납입)까지 날 수 */
export function guideStats(records: IpoRecord[], today: string): GuideStats {
  const y = String(openYear(today)), l = records.filter(r => r.listingType === 'general' && r.dates.listing?.startsWith(y) && r.dates.listing <= today);
  const days = l.filter(r => r.dates.subscriptionStart && r.dates.subscriptionEnd), priced = l.filter(r => r.offer.finalPrice && r.prices.firstDayClose);
  const back = days.map(r => r.dates.refund ?? r.dates.payment).map((d, i) => (d ? daysBetween(days[i].dates.subscriptionEnd!, d) : NaN)).filter(n => n > 0);
  return {
    year: +y, listed: priced.length, below: priced.filter(r => r.prices.firstDayClose! < r.offer.finalPrice!).length,
    twoDays: days.filter(r => daysBetween(r.dates.subscriptionStart!, r.dates.subscriptionEnd!) === 1).length, withDays: days.length,
    ...(back.length ? { refundMin: Math.min(...back), refundMax: Math.max(...back) } : {}),
    medianRetail: median(l.map(r => r.results.retailCompetition).filter((x): x is number => x != null)),
  };
}

/** 청약증거금: 청약금액의 절반 */
export const depositFor = (price: number, shares: number, rate = 0.5) => Math.round(price * shares * rate);
