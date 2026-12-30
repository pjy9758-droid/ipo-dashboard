import type { IpoRecord } from './types';
import { addDays, weekStartOf } from './dates';
import { nextWeekDays } from './headline';

/** 맨 위 '이번 주·다음 주' 숫자에서 이 사람이 아직 확인하지 않은 변화. 본 것은 그 사람의 기기에만 적어 둔다 (사용자 요청, 2026-12-30) */
const outcome = { approved: '승인', rejected: '미승인·철회', withdrawn: '미승인·철회' } as Record<string, string>;
export const heroKey = (label: string, name: string, date: string) => `${label}|${name}|${date}`;

/** known: 이미 안 것 (처음이면 null). 화면에 나오지 않는 일정은 바로 안 것으로 쳐서, 주가 바뀌어 들어온 것을 새것으로 착각하지 않는다 */
export function heroNews(records: IpoRecord[], today: string, known: string[] | null): { fresh: string[]; known: string[] } {
  const monday = weekStartOf(today), from = addDays(monday, -7), all: string[] = [], shown = new Set<string>();
  const add = (label: string | undefined, name: string, date: string | undefined, inView: boolean) => { if (!label || !date || date < from) return; const k = heroKey(label, name, date); all.push(k); if (inView) shown.add(k); };
  const week = (d?: string) => !!d && d >= monday && d <= today;
  for (const { name, dates: d, reviewOutcome } of records) {
    add('신규 청구', name, d.preReviewFiled, week(d.preReviewFiled)); add(outcome[reviewOutcome ?? ''], name, d.reviewResult, week(d.reviewResult));
    add('수요예측', name, d.demandForecastStart, false); add('청약', name, d.subscriptionStart, false); add('상장', name, d.listing, false);
  }
  for (const e of nextWeekDays(records, today).flatMap(x => x.events.map(v => ({ ...v, date: x.date })))) add(e.kind, e.name, e.date, true);
  const yesterday = addDays(today, -1), old = known && new Set(known);
  const recent = (k: string) => /^(신규 청구|승인|미승인·철회)\|/.test(k) && k.slice(-10) >= yesterday;   // 처음 온 사람에게는 어제와 오늘 나온 결과만
  const fresh = [...new Set(all)].filter(k => shown.has(k) && (old ? !old.has(k) : recent(k)));
  return { fresh, known: [...new Set(all)].filter(k => !fresh.includes(k)) };
}
export const markSeen = (known: string[], keys: string[]): string[] => [...new Set([...known, ...keys])];

const KEY = 'hero-seen';
export function readSeen(): string[] | null { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return Array.isArray(v) ? v : null; } catch { return null; } }
export function writeSeen(known: string[]): void { try { localStorage.setItem(KEY, JSON.stringify(known)); } catch { /* 저장소를 막아 둔 브라우저 */ } }
