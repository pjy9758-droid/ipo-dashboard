import { addDays } from './dates';
import type { OverhangRow } from './overhang';

/** 한 주에 풀리는 물량. key: 그 주 월요일, 금액은 주식 수 × 최근 종가(원), top: 가장 많이 풀리는 회사, topV: 그 회사 몫, n: 목록의 건수 */
export interface ReleaseWeek { key: string; inst: number; rest: number; n: number; top?: string; topV: number }

export const mondayOf = (d: string) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));

/** 오늘이 든 주부터 마지막 날이 든 주까지, 풀리는 것이 없는 주도 자리를 둔다. 신주인수권은 행사가 시작될 뿐 풀리는 주식이 아니라 금액에서 뺀다 */
export function weeklyReleases(rows: OverhangRow[], today: string, days: number): ReleaseWeek[] {
  const out = new Map<string, ReleaseWeek>(), by = new Map<string, Map<string, number>>();
  for (let k = mondayOf(today); k <= addDays(today, days); k = addDays(k, 7)) { out.set(k, { key: k, inst: 0, rest: 0, n: 0, topV: 0 }); by.set(k, new Map()); }
  for (const r of rows) {
    const k = mondayOf(r.date), w = out.get(k);
    if (!w) continue;
    w.n++;
    if (r.kind === 'warrant' || !r.shares || !r.latest) continue;
    const v = r.shares * r.latest, m = by.get(k)!, sum = (m.get(r.name) ?? 0) + v;
    w[r.kind === 'institution' ? 'inst' : 'rest'] += v; m.set(r.name, sum);
    if (sum > w.topV) { w.topV = sum; w.top = r.name; }
  }
  return [...out.values()];
}

/** 막대 위 숫자가 옆 막대의 숫자와 겹치지 않는 것만 고른다 (큰 값부터). pitch: 막대 하나의 자리 너비, height: 가장 긴 막대의 높이 (px) */
export function clearLabels(values: number[], pitch: number, height: number): Set<number> {
  const max = Math.max(...values, 1), wide = (v: number) => String(Math.round(v)).length * 6.4 + (v >= 1000 ? 3 : 0), top = (v: number) => v / max * height, out = new Set<number>();
  for (const [v, i] of values.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0])) {
    if (![...out].some(j => Math.abs(top(v) - top(values[j])) < 14 && (wide(v) + wide(values[j])) / 2 + 2 > Math.abs(i - j) * pitch)) out.add(i);
  }
  return out;
}

/** 양옆 near칸 안의 막대가 모두 더 낮은가: 막대 너비보다 긴 회사 이름은 이때만 이웃과 겹치지 않는다 */
export const peak = (values: number[], i: number, near: number): boolean => values.every((v, j) => j === i || Math.abs(i - j) > near || v < values[i]);
