import type { IpoRecord, Market } from './types';
import { addDays, daysBetween } from './dates';
import { currentStage } from './stage';
import { MARKET_LABEL } from './format';
import { brokerShort, leadBrokers } from './brokers';

export interface QueueRow {
  id: string; name: string; market: Market; spac: boolean; filed: string; days: number;
  /** 같은 무리(시장별, 스팩은 따로)의 최근 1년 승인까지 걸린 날 중간값. 기준이 없으면 없음 */
  benchmark?: number; over?: number; expected?: string; sponsors: string[];
}
export interface Benchmark { key: string; median: number; n: number }

const groupOf = (r: IpoRecord) => (r.listingType === 'spac' ? '스팩' : MARKET_LABEL[r.market]);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/** 예비심사 대기 순서판: 아직 결과가 없는 청구를 오래 기다린 순으로, 최근 1년 승인 기간 중간값과 비교 */
export function reviewQueue(records: IpoRecord[], today: string): { rows: QueueRow[]; benchmarks: Benchmark[] } {
  const from = addDays(today, -365);
  const by = new Map<string, number[]>();
  for (const r of records) {
    const f = r.dates.preReviewFiled, d = r.dates.reviewResult;
    if (r.reviewOutcome !== 'approved' || !f || !d || d < from || d > today) continue;
    const k = groupOf(r);
    by.set(k, [...(by.get(k) ?? []), daysBetween(f, d)]);
  }
  const benchmarks = [...by].map(([key, xs]) => ({ key, median: median(xs), n: xs.length }));
  const bm = new Map(benchmarks.map(b => [b.key, b.median]));
  const rows = records.filter(r => r.dates.preReviewFiled && currentStage(r, today) === 'pre_review')
    .map(r => {
      const filed = r.dates.preReviewFiled!, days = daysBetween(filed, today), b = bm.get(groupOf(r));
      const sp = r.preReview?.sponsors?.length ? [...new Set(r.preReview.sponsors.map(brokerShort))] : leadBrokers(r);
      return { id: r.id, name: r.name, market: r.market, spac: r.listingType === 'spac', filed, days, sponsors: sp,
        ...(b != null ? { benchmark: b, over: days - b, expected: addDays(filed, b) } : {}) };
    })
    .sort((a, b) => a.filed.localeCompare(b.filed, 'ko') || a.name.localeCompare(b.name, 'ko'));
  return { rows, benchmarks };
}
