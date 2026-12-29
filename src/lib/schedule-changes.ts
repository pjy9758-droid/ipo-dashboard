import type { IpoRecord } from './types';
import { addDays } from './dates';

/** 수집 사이에 바뀐 공모·상장 일정 한 건 */
export interface ScheduleChange {
  id: string;
  name: string;
  field: ScheduleField;
  from: string;
  to: string;
  /** 바뀐 것을 발견한 수집 시각 (ISO) */
  at: string;
}

export type ScheduleField = 'demandForecastStart' | 'demandForecastEnd' | 'subscriptionStart' | 'subscriptionEnd' | 'listing';
const FIELDS: ScheduleField[] = ['demandForecastStart', 'demandForecastEnd', 'subscriptionStart', 'subscriptionEnd', 'listing'];

export const FIELD_LABEL: Record<ScheduleField, string> = {
  demandForecastStart: '수요예측 시작', demandForecastEnd: '수요예측 끝', subscriptionStart: '청약 시작', subscriptionEnd: '청약 끝', listing: '상장일',
};

/** 지난 수집과 이번 수집을 비교해, 일정이 가까운(어제부터 60일 안) 회사의 날짜가 옮겨진 것만 찾는다.
 *  날짜가 새로 생기거나 없어진 것은 변경으로 보지 않는다 (새 신고서, 연기 뒤 상장일 비움). */
export function detectScheduleChanges(prev: IpoRecord[], next: IpoRecord[], at: string, today: string): ScheduleChange[] {
  const before = new Map(prev.map(r => [r.id, r]));
  const lo = addDays(today, -1), hi = addDays(today, 60);
  const near = (d?: string) => !!d && d >= lo && d <= hi;
  const out: ScheduleChange[] = [];
  for (const r of next) {
    const p = before.get(r.id);
    if (!p) continue;
    for (const f of FIELDS) {
      const a = p.dates[f], b = r.dates[f];
      if (a && b && a !== b && (near(a) || near(b))) out.push({ id: r.id, name: r.name, field: f, from: a, to: b, at });
    }
  }
  return out;
}

/** 새로 찾은 변경을 앞에 붙이고, 30일 지난 것은 버린다 */
export function mergeScheduleChanges(old: ScheduleChange[], found: ScheduleChange[], today: string): ScheduleChange[] {
  const cut = addDays(today, -30);
  return [...found, ...old].filter(c => c.at.slice(0, 10) >= cut).sort((a, b) => b.at.localeCompare(a.at, 'ko'));
}

/** 최근 7일 안에 일정이 바뀐 회사: id → 변경 목록 (최근 것 먼저) */
export function recentChanges(changes: ScheduleChange[], today: string): Record<string, ScheduleChange[]> {
  const cut = addDays(today, -7);
  const out: Record<string, ScheduleChange[]> = {};
  for (const c of changes) if (c.at.slice(0, 10) >= cut) (out[c.id] ??= []).push(c);
  return out;
}

/** '청약 시작 12.22 → 12.29' 꼴 한 줄 설명 */
export function changeText(c: ScheduleChange): string {
  const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
  return `${FIELD_LABEL[c.field]} ${md(c.from)} → ${md(c.to)}`;
}
