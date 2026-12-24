import type { IpoRecord } from './types';
import { addDays } from './dates';
import { currentStage } from './stage';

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

/** 다음 주 월~금에 시작하는 수요예측·청약과 상장하는 회사 (철회·미승인은 뺀다) */
export function nextWeek(records: IpoRecord[], today: string): [EventKind, string[]][] {
  const all = weekSchedule(records.filter(r => !['withdrawn', 'rejected'].includes(currentStage(r, today))), addDays(today, 7)).flatMap(d => d.events);
  return (['수요예측', '청약', '상장'] as const).map(k => [k, [...new Set(all.filter(e => e.kind === k).map(e => e.id))]]);
}

export interface HeadPart { text: string; em?: boolean; after?: string; ids?: string[]; waiting?: boolean }   // after: 앞 조각 끝에 붙는 쉼표 (줄 맨 앞에 쉼표가 오지 않게)

/** 맨 위 제목: 오늘 진행 중인 일정(강조) · 이번 주 전체 일정 · 공모 대기 회사 수 */
export function todayHeadline(records: IpoRecord[], today: string, waiting: number): HeadPart[] {
  const within = (a?: string, b?: string) => !!a && a <= today && today <= (b ?? a);
  const ids = (f: (r: IpoRecord) => boolean) => records.filter(f).map(r => r.id);
  const now: [EventKind, string[]][] = [
    ['수요예측', ids(r => within(r.dates.demandForecastStart, r.dates.demandForecastEnd))],
    ['청약', ids(r => within(r.dates.subscriptionStart, r.dates.subscriptionEnd))],
    ['상장', ids(r => r.dates.listing === today)],
  ];
  // 이번 주는 월~금 전체(지난 날과 오늘 포함). 오늘 것뿐인 종류는 되풀이하지 않는다
  const all = weekSchedule(records, today).flatMap(d => d.events);
  const week: [EventKind, string[]][] = now.map(([k, cur]) => {
    const v = [...new Set(all.filter(e => e.kind === k).map(e => e.id))];
    return [k, v.every(id => cur.includes(id)) ? [] : v];
  });
  // 'N곳 청약' 꼴로, 둘 이상이면 마지막은 '과'로 잇는다 (수요예측·청약·상장 모두 받침으로 끝남)
  const list = (xs: [EventKind, string[]][], em: boolean): HeadPart[] => {
    const ys = xs.filter(([, v]) => v.length > 0);
    return ys.flatMap(([k, v], i) => [...(i === 0 ? [] : [{ text: i === ys.length - 1 ? '과 ' : ', ' }]), { text: `${v.length}곳 ${k}`, em, ids: v }]);
  };
  const out: HeadPart[] = [];
  const a = list(now, true), b = list(week, false);
  if (a.length) out.push({ text: '오늘 ' }, ...a);
  if (b.length) out.push({ text: `${a.length ? ', ' : ''}이번 주 ` }, ...b);
  if (!a.length && !b.length) out.push({ text: waiting ? `이번 주 공모 일정은 없고, ${waiting}곳이 공모를 기다리는 중` : '이번 주 공모 일정은 없고, 공모를 기다리는 곳도 없음' });
  else if (waiting) out.push({ text: ', ' }, { text: `${waiting}곳은`, waiting: true }, { text: ' 공모를 기다리는 중' });
  else out.push({ text: ', 공모를 기다리는 곳은 없음' });
  // 조각은 줄바꿈 없이 그려지므로, 맨 앞 쉼표는 앞 조각 끝으로 옮긴다
  for (let i = 1; i < out.length; i++) if (out[i].text.startsWith(',')) { out[i - 1] = { ...out[i - 1], after: `${out[i - 1].after ?? ''},` }; out[i] = { ...out[i], text: out[i].text.slice(1) }; }
  return out;
}
