import type { IpoRecord } from './types';
import { addDays, weekStartOf } from './dates';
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
  return events(records).filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date, 'ko') || a.name.localeCompare(b.name, 'ko'));
}

/** 그 주 월~금 날짜별 일정. 지난 날도 보이고, 주말에는 끝나는 주를 그대로 둔다 (신규 청구 수와 같은 월~일 기준) */
export function weekSchedule(records: IpoRecord[], today: string): { date: string; events: { id: string; name: string; kind: EventKind }[] }[] {
  const start = weekStartOf(today), all = events(records);
  return [0, 1, 2, 3, 4].map(i => addDays(start, i)).map(date => ({ date, events: all.filter(e => e.date === date).map(({ id, name, kind }) => ({ id, name, kind })) }));
}

const alive = (records: IpoRecord[], today: string) => records.filter(r => !['withdrawn', 'rejected'].includes(currentStage(r, today)));

/** 한 주는 일요일에 시작한다 (사용자 결정, 2026-12-27): 일요일의 '이번 주'는 다가오는 월~금, 그날 나온 심사 소식은 '지난주' 것 */
export const isSunday = (today: string): boolean => weekStartOf(addDays(today, 1)) !== weekStartOf(today);

/** 메인의 큰 문장과 일정 칸이 보여 줄 이번 주 월~금. later는 그 주가 통째로 비었을 때 그 뒤의 첫 일정 */
export function boardWeek(records: IpoRecord[], today: string): { days: ReturnType<typeof weekSchedule>; later?: IpoEvent } {
  const sunday = isSunday(today), rows = alive(records, today), days = sunday ? weekSchedule(rows, addDays(today, 1)) : weekSchedule(records, today);
  return { days, later: days.some(d => d.events.length) ? undefined : upcomingEvents(rows, addDays(days[4].date, 1))[0] };
}

/** 일정 칸이 눌러서 바꿔 보여 줄 다음 주 월~금 (철회·미승인은 뺀다) */
export const nextWeekDays = (records: IpoRecord[], today: string): ReturnType<typeof weekSchedule> => weekSchedule(alive(records, today), addDays(today, isSunday(today) ? 8 : 7));

/** 다음 주 월~금에 시작하는 수요예측·청약과 상장하는 회사 (철회·미승인은 뺀다) */
export function nextWeek(records: IpoRecord[], today: string): [EventKind, string[]][] {
  const all = nextWeekDays(records, today).flatMap(d => d.events);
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
  // 그 주 월~금 전체(지난 날과 오늘 포함). 오늘 것뿐인 종류는 되풀이하지 않는다
  const all = boardWeek(records, today).days.flatMap(d => d.events);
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
  const quiet = !a.length && !b.length;
  if (quiet) out.push({ text: '이번 주 공모 일정은 없고' });
  if (waiting) out.push({ text: ', ' }, { text: `${waiting}곳은`, waiting: true }, { text: ' 공모를 기다리는 중' });
  else out.push({ text: `, 공모를 기다리는 곳${quiet ? '도' : '은'} 없음` });
  // 조각은 줄바꿈 없이 그려지므로, 맨 앞 쉼표는 앞 조각 끝으로 옮긴다
  for (let i = 1; i < out.length; i++) if (out[i].text.startsWith(',')) { out[i - 1] = { ...out[i - 1], after: `${out[i - 1].after ?? ''},` }; out[i] = { ...out[i], text: out[i].text.slice(1) }; }
  return out;
}
