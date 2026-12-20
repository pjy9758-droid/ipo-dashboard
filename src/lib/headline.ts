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

/** 그 주 월~금 날짜별 일정 (지난 날도 보임, 주말이면 다음 주 월~금) */
export function weekSchedule(records: IpoRecord[], today: string): { date: string; events: { id: string; name: string; kind: EventKind }[] }[] {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();   // 0 일 … 6 토
  const start = dow === 6 ? addDays(today, 2) : dow === 0 ? addDays(today, 1) : addDays(today, 1 - dow);
  const startDow = new Date(`${start}T00:00:00Z`).getUTCDay();
  const all = events(records);
  const days = [];
  for (let i = 0; i <= 5 - startDow; i++) {
    const date = addDays(start, i);
    days.push({ date, events: all.filter(e => e.date === date).map(({ id, name, kind }) => ({ id, name, kind })) });
  }
  return days;
}

export interface HeadPart { text: string; em?: boolean; after?: string }   // after: 앞 조각 끝에 붙는 쉼표 (줄 맨 앞에 쉼표가 오지 않게)

/** 맨 위 제목: 오늘 진행 중인 일정(강조) · 이번 주 남은 일정 · 공모 대기 회사 수 */
export function todayHeadline(records: IpoRecord[], today: string, waiting: number): HeadPart[] {
  const within = (a?: string, b?: string) => !!a && a <= today && today <= (b ?? a);
  const now: [EventKind, number][] = [
    ['수요예측', records.filter(r => within(r.dates.demandForecastStart, r.dates.demandForecastEnd)).length],
    ['청약', records.filter(r => within(r.dates.subscriptionStart, r.dates.subscriptionEnd)).length],
    ['상장', records.filter(r => r.dates.listing === today).length],
  ];
  const rest = weekSchedule(records, today).filter(d => d.date > today).flatMap(d => d.events);
  const later: [EventKind, number][] = (['수요예측', '청약', '상장'] as EventKind[])
    .map(k => [k, new Set(rest.filter(e => e.kind === k).map(e => e.id)).size]);
  // 'N곳 청약' 꼴로, 둘 이상이면 마지막은 '과'로 잇는다 (수요예측·청약·상장 모두 받침으로 끝남)
  const list = (xs: [EventKind, number][], em: boolean): HeadPart[] => {
    const ys = xs.filter(([, n]) => n > 0);
    return ys.flatMap(([k, n], i) => [...(i === 0 ? [] : [{ text: i === ys.length - 1 ? '과 ' : ', ' }]), { text: `${n}곳 ${k}`, em }]);
  };
  const out: HeadPart[] = [];
  const a = list(now, true), b = list(later, false);
  if (a.length) out.push({ text: '오늘 ' }, ...a);
  if (b.length) out.push({ text: `${a.length ? ', ' : ''}이번 주 ` }, ...b);
  if (!a.length && !b.length) out.push({ text: waiting ? `이번 주 공모 일정은 없고, ${waiting}곳이 공모를 기다리는 중` : '이번 주 공모 일정은 없고, 공모를 기다리는 곳도 없음' });
  else out.push({ text: waiting ? `, ${waiting}곳은 공모를 기다리는 중` : ', 공모를 기다리는 곳은 없음' });
  // 조각은 줄바꿈 없이 그려지므로, 맨 앞 쉼표는 앞 조각 끝으로 옮긴다
  for (let i = 1; i < out.length; i++) if (out[i].text.startsWith(',')) { out[i - 1] = { ...out[i - 1], after: `${out[i - 1].after ?? ''},` }; out[i] = { ...out[i], text: out[i].text.slice(1) }; }
  return out;
}
