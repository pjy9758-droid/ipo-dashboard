import type { IpoRecord } from './types';

/** 백만원 단위 매출액·영업이익·당기순이익 */
export interface Figures { rev: number | null; op: number | null; net: number | null }
export type Statement = '별도' | '연결';

/** 회사 하나: 신고서 추정치(연도별)와 상장 뒤 실제 실적(연도별) */
export interface EstimateEntry {
  rcept: string; at: string; statement: Statement;
  used: number[];                                   // 공모가 산정에 쓴 추정 연도
  est: Record<string, Figures>;
  ok: boolean;                                      // 숫자 인용이 원문에서 확인됨
  actual: Record<string, Figures & { fs: Statement }>;
}
export interface EstimatesFile { v: number; byId: Record<string, EstimateEntry | { none: true }> }

/** 달성률: 실제 ÷ 추정. 추정이 0 이하이면 계산하지 않음 (적자 추정은 비율이 뜻이 없음) */
export function achievement(est: number | null, act: number | null): number | null {
  if (est == null || act == null || est <= 0) return null;
  return act / est;
}

/** 흑자를 추정했는데 적자가 난 회사의 비율(-2025% 같은 값)은 뜻이 없어 화면과 엑셀에 '적자'로 적는다. 순서를 매기고 달성 여부를 셀 때만 숫자를 쓴다 */
export const lossText = (rate: number | null): '적자' | null => (rate != null && rate < 0 ? '적자' : null);

export interface EstimateRow {
  id: string; name: string; listing: string; brokers: string[]; year: string; used: boolean;
  est: Figures; act: Figures; revRate: number | null; netRate: number | null; ok: boolean;
  /** 대표 연도 말고 신고서에 있는 다른 추정 연도 (실적이 아직 없으면 act가 null) */
  others: { year: string; used: boolean; est: Figures; act: Figures | null; revRate: number | null; netRate: number | null }[];
}

/** 달러로 공시하는 외국 법인: 추정치(원)와 실제 실적(달러)을 비교할 수 없다 */
const DOLLAR_FILERS = new Set(['코오롱티슈진', '네오이뮨텍']);
/** 실제 매출이 추정의 6배를 넘으면 단위를 잘못 읽었거나 일부 사업만의 추정치다 */
const comparable = (e: EstimateEntry) => !Object.keys(e.est).some(y => { const a = e.actual[y]?.rev, x = e.est[y].rev; return a != null && x != null && x > 0 && a / x > 6; });

/** 표 한 줄 = 회사 하나의 대표 연도: 공모가 산정에 쓴 연도 중 실적이 나온 가장 늦은 해, 없으면 실적이 나온 가장 늦은 추정 연도 */
export function estimateRows(records: IpoRecord[], data: EstimatesFile['byId'], brokersOf: (r: IpoRecord) => string[]): EstimateRow[] {
  const rows: EstimateRow[] = [];
  for (const r of records) {
    const e = data[r.id];
    if (!e || 'none' in e || DOLLAR_FILERS.has(r.name) || !comparable(e)) continue;
    const years = Object.keys(e.est).filter(y => e.actual[y]).sort();
    if (!years.length) continue;
    const usedDone = years.filter(y => e.used.includes(Number(y)));
    const year = (usedDone.length ? usedDone : years).at(-1)!;
    const est = e.est[year], act = e.actual[year];
    rows.push({ id: r.id, name: r.name, listing: r.dates.listing ?? '', brokers: brokersOf(r), year, used: e.used.includes(Number(year)),
      est, act, revRate: achievement(est.rev, act.rev), netRate: achievement(est.net, act.net), ok: e.ok,
      others: Object.keys(e.est).filter(y => y !== year).sort().map(y => {
        const o = e.actual[y] ?? null, f = e.est[y];
        return { year: y, used: e.used.includes(Number(y)), est: f, act: o, revRate: o ? achievement(f.rev, o.rev) : null, netRate: o ? achievement(f.net, o.net) : null };
      }) });
  }
  return rows.sort((a, b) => b.listing.localeCompare(a.listing, 'ko'));
}

const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** 주관사별: 딜 수, 매출·순이익 달성률 중간값, 추정 순이익을 달성한 비율 (공동 대표주관은 각각 셈) */
export function brokerAccuracy(rows: EstimateRow[], minDeals = 3) {
  const by = new Map<string, EstimateRow[]>();
  for (const x of rows) for (const b of x.brokers) by.set(b, [...(by.get(b) ?? []), x]);
  return [...by].filter(([, xs]) => xs.length >= minDeals).map(([broker, xs]) => {
    const net = xs.flatMap(x => (x.netRate == null ? [] : [x.netRate]));
    return { broker, count: xs.length, revMedian: median(xs.flatMap(x => (x.revRate == null ? [] : [x.revRate]))), netMedian: median(net), hit: net.length ? net.filter(v => v >= 1).length / net.length : null };
  }).sort((a, b) => b.count - a.count || a.broker.localeCompare(b.broker, 'ko'));
}

export { median as medianOf };
