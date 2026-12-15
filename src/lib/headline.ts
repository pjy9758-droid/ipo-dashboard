import type { IpoRecord } from './types';
import { addDays } from './dates';

export type EventKind = '수요예측' | '청약' | '상장';
export interface IpoEvent { date: string; id: string; name: string; kind: EventKind }

/** 기록에서 일정(수요예측 시작, 청약 시작, 상장) 목록 */
function events(records: IpoRecord[]): IpoEvent[] {
  const out: IpoEvent[] = [];
  for (const r of records) {
    if (r.dates.demandForecastStart) out.push({ date: r.dates.demandForecastStart, id: r.id, name: r.name, kind: '수요예측' });
    if (r.dates.subscriptionStart) out.push({ date: r.dates.subscriptionStart, id: r.id, name: r.name, kind: '청약' });
    if (r.dates.listing) out.push({ date: r.dates.listing, id: r.id, name: r.name, kind: '상장' });
  }
  return out;
}

export function upcomingEvents(records: IpoRecord[], today: string): IpoEvent[] {
  return events(records).filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** 오늘부터 그 주 금요일까지 (주말이면 다음 주 월~금) 날짜별 일정 */
export function weekSchedule(records: IpoRecord[], today: string): { date: string; events: { id: string; name: string; kind: EventKind }[] }[] {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();   // 0 일 … 6 토
  const start = dow === 6 ? addDays(today, 2) : dow === 0 ? addDays(today, 1) : today;
  const startDow = new Date(`${start}T00:00:00Z`).getUTCDay();
  const all = events(records);
  const days = [];
  for (let i = 0; i <= 5 - startDow; i++) {
    const date = addDays(start, i);
    days.push({ date, events: all.filter(e => e.date === date).map(({ id, name, kind }) => ({ id, name, kind })) });
  }
  return days;
}

const md = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

/** 맨 위 한 문장. parts 중 강조할 조각은 'N곳'으로 끝나는 것 */
export function makeHeadline(counts: { demand_forecast: number; subscription: number }, upcoming: IpoEvent[]): { parts: string[] } {
  const { demand_forecast: d, subscription: s } = counts;
  if (d && s) return { parts: ['이번 주 ', `수요예측 ${d}곳`, ', ', `청약 ${s}곳`, ' 진행 중'] };
  if (d) return { parts: ['지금 ', `수요예측 ${d}곳`, ' 진행 중'] };
  if (s) return { parts: ['지금 ', `청약 ${s}곳`, ' 진행 중'] };
  const next = upcoming[0];
  if (next) return { parts: [`다음 일정: ${md(next.date)} ${next.name} `, next.kind] };
  return { parts: ['진행 중인 공모 일정 없음'] };
}
