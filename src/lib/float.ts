import { addDays, addMonths, daysBetween } from './dates';

/** 유통가능물량 자료 한 건 (data/float.json). steps: 상장 후 m개월에 유통가능한 누적 주식 수 */
export interface FloatEntry {
  no: string; seen?: string; total: number; steps: { m: number; n: number }[]; who?: Record<string, Record<string, number>>; src: 'period' | 'holders'; left?: number;
  /** 증권발행실적보고서의 기관 확약 배정 주식 수. lock 이 없으면 보고서는 나왔지만 표를 읽지 못한 것 */
  inst?: { no?: string; lock?: Partial<Record<'15d' | '1m' | '3m' | '6m', number>> };
}
export interface FloatRow { m: number; label: string; date?: string; dday?: number; past: boolean; added: number; cum: number; pct: number; who: string[] }

export const INST = { '15d': 0.5, '1m': 1, '3m': 3, '6m': 6 } as const;
export const periodLabel = (m: number) => {
  if (m === 0) return '상장일';
  if (m < 1 || !Number.isInteger(m)) return `${Math.round(m * 30)}일`;
  const y = Math.floor(m / 12), k = m % 12;
  return [y && `${y}년`, k && `${k}개월`].filter(Boolean).join(' ');
};
/** 신고서의 15일 뒤 해제분이 기관 15일 확약과 같으면 확약까지 이미 반영한 표 */
export const instCounted = (e: FloatEntry) => {
  const i = e.steps.findIndex(s => s.m === 0.5), d15 = e.inst?.lock?.['15d'] ?? 0;
  return i > 0 && d15 > 0 && Math.abs(e.steps[i].n - e.steps[i - 1].n - d15) <= d15 * 0.01;
};
/** 상장일 물량에서 기관 확약분을 뺄 것인가. 이미 반영한 표면 다시 빼지 않는다 */
export const instApplied = (e: FloatEntry) => {
  const sum = Object.values(e.inst?.lock ?? {}).reduce((a, x) => a + (x ?? 0), 0);
  return sum > 0 && sum < e.steps[0].n && !instCounted(e);
};

export const releaseDate = (listing: string, m: number) => (m === 0 ? listing : Number.isInteger(m) ? addMonths(listing, m) : addDays(listing, Math.round(m * 30)));

/** 좁은 칸에 적는 주식 수: 362만주, 1.28억주 */
export const manShares = (n: number) => (n >= 1e8 ? `${(n / 1e8).toFixed(2)}억주` : n >= 1e4 ? `${Math.round(n / 1e4).toLocaleString('ko-KR')}만주` : `${n.toLocaleString('ko-KR')}주`);

/** 목록에 보일 상장일 유통가능 물량. before: 기관 확약 배정이 아직 공시되지 않아 빼지 못한 숫자 */
export interface DayOneFloat { n: number; pct: number; before?: true; /** 상장 뒤 풀리는 날과 그날부터의 누적 비율 */ steps?: [string, number][] }
export function dayOneFloat(e: FloatEntry, listing?: string): DayOneFloat {
  const round = (x: number) => Math.round(x * 1e4) / 1e4, [r, ...later] = floatRows(e, listing, '');
  return { n: r.added, pct: round(r.pct), ...(e.inst ? {} : { before: true as const }), ...(listing ? { steps: later.map(x => [x.date!, round(x.pct)] as [string, number]) } : {}) };
}
/** 보는 날 기준 유통 비율: 신고서의 해제 일정대로 풀렸다고 본 값 */
export const floatNow = (f: DayOneFloat, today: string) => (f.steps ?? []).reduce((p, [d, x]) => (d <= today ? x : p), f.pct);

/** 시점마다 새로 풀리는 주식과 누적 유통가능 비율. 새로 풀리는 것이 없는 시점은 뺀다 */
export function floatRows(e: FloatEntry, listing: string | undefined, today: string): FloatRow[] {
  const add = new Map<number, number>(), who = new Map<number, string[]>();
  e.steps.forEach((s, i) => { add.set(s.m, s.n - (i ? e.steps[i - 1].n : 0)); who.set(s.m, Object.keys(e.who?.[String(s.m)] ?? {})); });
  if (instApplied(e)) for (const [k, n] of Object.entries(e.inst!.lock!) as [keyof typeof INST, number][]) {
    if (!n) continue;
    const m = INST[k];
    add.set(0, add.get(0)! - n); add.set(m, (add.get(m) ?? 0) + n); who.set(m, [...(who.get(m) ?? []), '기관 확약']);
  }
  let cum = 0;
  return [...add].sort((a, b) => a[0] - b[0]).filter(([m, n]) => m === 0 || n > 0).map(([m, added]) => {
    cum += added;
    const date = listing && releaseDate(listing, m);
    return { m, label: periodLabel(m), date, ...(date ? { dday: daysBetween(today, date) } : {}), past: !!date && date <= today, added, cum, pct: cum / e.total, who: who.get(m) ?? [] };
  });
}
