import type { IpoRecord, Market } from './types';
import { addDays, addMonths } from './dates';

export type CalKind = 'filing' | 'demand' | 'subscription' | 'payment' | 'listing' | 'unlock' | 'expiry';
export const CAL_KINDS: { key: CalKind; label: string }[] = [
  { key: 'filing', label: '신고서제출' }, { key: 'demand', label: '수요예측' }, { key: 'subscription', label: '청약' },
  { key: 'payment', label: '납입' }, { key: 'listing', label: '상장' },
  { key: 'unlock', label: '확약 해제' }, { key: 'expiry', label: '승인 만료' },
];
export const CAL_SHORT: Record<CalKind, string> = { filing: '신고', demand: '수요', subscription: '청약', payment: '납입', listing: '상장', unlock: '해제', expiry: '만료' };

export interface CalEvent { id: string; name: string; market: Market; brokers: string[]; kind: CalKind; start: string; end: string; note?: string }

/** 기관 의무보유 확약 기간 (상장일부터) */
const LOCKUPS: [string, (d: string) => string][] = [['15일', d => addDays(d, 15)], ['1개월', d => addMonths(d, 1)], ['3개월', d => addMonths(d, 3)], ['6개월', d => addMonths(d, 6)]];

/** 공모 한 건을 신고서제출·수요예측·청약·납입·상장 일정으로 나눈다. 끝 날짜가 없으면 하루.
 *  기관 확약이 있으면 상장일부터 15일·1·3·6개월 뒤를 확약 해제일로, 승인 뒤 신고서를 내지 않았으면 승인 6개월 뒤를 승인 만료일로 더한다 */
export function calendarEvents(records: IpoRecord[]): CalEvent[] {
  const out: CalEvent[] = [];
  for (const r of records) {
    const d = r.dates;
    const base = { id: r.id, name: r.name, market: r.market, brokers: r.offer.underwriters };
    const add = (kind: CalKind, start?: string, end?: string, note?: string) => {
      if (start) out.push({ ...base, kind, start, end: end && end >= start ? end : start, ...(note ? { note } : {}) });
    };
    add('filing', d.registrationFiled);
    add('demand', d.demandForecastStart, d.demandForecastEnd);
    add('subscription', d.subscriptionStart, d.subscriptionEnd);
    add('payment', d.payment);
    add('listing', d.listing);
    if (d.listing && (r.results.lockupRatio ?? 0) > 0) for (const [n, f] of LOCKUPS) add('unlock', f(d.listing), undefined, n);
    if (r.reviewOutcome === 'approved' && d.reviewResult && !d.registrationFiled && !d.listing) add('expiry', addMonths(d.reviewResult, 6));
  }
  return out;
}

/** 일요일부터 시작하는 주들로 그 달을 덮는다 */
export function monthWeeks(year: number, month: number): string[][] {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const dow = new Date(first + 'T00:00:00Z').getUTCDay();
  let d = addDays(first, -dow);
  const nextMonth = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const weeks: string[][] = [];
  while (d < nextMonth) {
    const w: string[] = [];
    for (let i = 0; i < 7; i++) { w.push(d); d = addDays(d, 1); }
    weeks.push(w);
  }
  return weeks;
}

export interface Segment { event: CalEvent; col: number; span: number; lane: number; continues: boolean; continued: boolean }

/** 한 주에 걸친 일정을 그 주로 자르고, 겹치면 아래 줄(lane)로 쌓는다. col은 1(일)~7(토) */
export function weekSegments(events: CalEvent[], week: string[]): Segment[] {
  const first = week[0], last = week[6];
  const inWeek = events.filter(e => e.start <= last && e.end >= first)
    .sort((a, b) => (a.start < first ? first : a.start).localeCompare(b.start < first ? first : b.start, 'ko')
      || b.end.localeCompare(a.end, 'ko') || a.name.localeCompare(b.name, 'ko'));
  const lanes: string[] = [];   // 줄마다 마지막으로 차지한 날짜
  const out: Segment[] = [];
  for (const e of inWeek) {
    const s = e.start < first ? first : e.start, t = e.end > last ? last : e.end;
    let lane = lanes.findIndex(end => end < s);
    if (lane < 0) { lane = lanes.length; lanes.push(t); } else lanes[lane] = t;
    out.push({ event: e, col: week.indexOf(s) + 1, span: week.indexOf(t) - week.indexOf(s) + 1, lane, continues: e.end > last, continued: e.start < first });
  }
  return out;
}
