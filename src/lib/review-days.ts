import type { IpoRecord } from './types';
import { addDays, daysBetween } from './dates';

export const reviewKey = (r: IpoRecord) => `${r.listingType} ${r.market}`;

/** 보통 심사 기간: 최근 1년 승인된 곳의 청구부터 승인까지 날수의 가운데 값 (유형과 시장별). 10곳이 안 되면 보통이라 할 수 없어 뺀다 */
export function usualReviewDays(records: IpoRecord[], today: string): Record<string, number> {
  const from = addDays(today, -365), g: Record<string, number[]> = {};
  for (const r of records) {
    const { preReviewFiled: a, reviewResult: b } = r.dates;
    if (r.reviewOutcome === 'approved' && a && b && b > from && b <= today) (g[reviewKey(r)] ??= []).push(daysBetween(a, b));
  }
  return Object.fromEntries(Object.entries(g).filter(([, x]) => x.length >= 10).map(([k, x]) => [k, x.sort((p, q) => p - q)[Math.floor(x.length / 2)]]));
}
