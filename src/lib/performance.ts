import type { IpoRecord } from './types';
import { appliedDiscount, returnOf } from './format';
import { leadBrokers } from './brokers';
import { sectorOf } from './sector';
import { longReturn, type LongPrices } from './yearly';

export type Factor = 'inst' | 'band' | 'lockup' | 'size' | 'discount' | 'broker' | 'sector' | 'theme';
export const FACTORS: { key: Factor; label: string; question: string }[] = [
  { key: 'inst', label: '기관경쟁률', question: '기관경쟁률이 높으면 상장 후 성과가 좋은가' },
  { key: 'band', label: '밴드 위치', question: '밴드 상단 이상으로 확정된 기업의 성과는' },
  { key: 'lockup', label: '확약 비율', question: '의무보유 확약이 많은 기업의 성과는' },
  { key: 'size', label: '공모 규모', question: '작은 딜과 큰 딜의 차이는' },
  { key: 'discount', label: '할인율', question: '공모가를 많이 할인한 딜의 성과는' },
  { key: 'broker', label: '대표주관', question: '주관사별 할인율과 상장 후 성과' },
  { key: 'sector', label: '섹터', question: '섹터별 상장 후 성과' },
  { key: 'theme', label: '테마', question: '테마별 상장 후 성과, 회사마다 대표 테마 하나' },
];
export type MetricKey = 'firstDay' | 'month1' | 'month3' | 'month6' | 'year1' | 'year2' | 'year3' | 'current';
export const METRICS: { key: MetricKey; label: string }[] = [
  { key: 'firstDay', label: '첫날' }, { key: 'month1', label: '1개월' }, { key: 'month3', label: '3개월' },
  { key: 'month6', label: '6개월' }, { key: 'year1', label: '1년' }, { key: 'year2', label: '2년' }, { key: 'year3', label: '3년' }, { key: 'current', label: '현재' },
];
export interface Metric { avg: number | null; median: number | null; n: number; up: number }
export interface PerfGroup { key: string; label: string; n: number; metrics: Record<MetricKey, Metric>; avgDiscount: number | null }

type Bucket = { key: string; label: string; test: (r: IpoRecord) => boolean };
const between = (get: (r: IpoRecord) => number | undefined | null, cuts: [string, string, number, number][]): Bucket[] =>
  cuts.map(([key, label, lo, hi]) => ({ key, label, test: r => { const v = get(r); return v != null && v >= lo && v < hi; } }));
const bandOf = (r: IpoRecord) => {
  const { finalPrice: p, priceBandLow: lo, priceBandHigh: hi } = r.offer;
  if (p == null || lo == null || hi == null) return undefined;
  return p > hi ? 'above' : p === hi ? 'top' : p > lo ? 'within' : p === lo ? 'bottom' : 'below';
};
const disc = (r: IpoRecord) => { const d = appliedDiscount(r.offer.finalPrice, r.offer.valuation, r.offer); return d == null ? undefined : d / 100; };
const BUCKETS: Record<Exclude<Factor, 'broker' | 'sector' | 'theme'>, Bucket[]> = {
  inst: between(r => r.results.institutionalCompetition, [['lt100', '100:1 미만', 0, 100], ['100', '100~500:1', 100, 500], ['500', '500~1,000:1', 500, 1000], ['1000', '1,000:1 이상', 1000, Infinity]]),
  band: (['above', 'top', 'within', 'bottom', 'below'] as const).map((k, i) => ({ key: k, label: ['상단 초과', '상단', '밴드 내', '하단', '하단 미만'][i], test: r => bandOf(r) === k })),
  lockup: between(r => r.results.lockupRatio, [['lt5', '5% 미만', 0, 0.05], ['5', '5~15%', 0.05, 0.15], ['15', '15~30%', 0.15, 0.3], ['30', '30% 이상', 0.3, Infinity]]),
  // 300억 이하 / 300억 초과~1,000억 미만 / 1,000억 이상
  size: [{ key: 's', label: '300억 이하', test: r => r.offer.amountKrw != null && r.offer.amountKrw <= 300e8 },
    { key: 'm', label: '300억~1,000억', test: r => r.offer.amountKrw != null && r.offer.amountKrw > 300e8 && r.offer.amountKrw < 1000e8 },
    { key: 'l', label: '1,000억 이상', test: r => r.offer.amountKrw != null && r.offer.amountKrw >= 1000e8 }],
  discount: between(disc, [['lt20', '20% 미만', -Infinity, 0.2], ['20', '20~30%', 0.2, 0.3], ['30', '30~40%', 0.3, 0.4], ['40', '40% 이상', 0.4, Infinity]]),
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const retOf = (r: IpoRecord, k: MetricKey, long?: LongPrices) => {
  if (k === 'year2' || k === 'year3') {   // 2·3년은 KRX 종가 (상장 후 그만큼 지난 회사만 값이 있다)
    const y = longReturn(r, long?.byId[r.id]?.[k], long?.now[r.id]);
    return y != null && Number.isFinite(y) ? y : undefined;
  }
  const x = returnOf(r, k === 'firstDay' ? r.prices.firstDayClose : k === 'current' ? r.prices.latest : r.prices[k]);
  if (x == null || !Number.isFinite(x)) return undefined;
  if (k === 'firstDay' && (x < -0.4 || x > 3)) return undefined;   // 공모가의 60~400% 밖은 분할·병합으로 고친 값
  return x;
};

function summarize(key: string, label: string, rs: IpoRecord[], long?: LongPrices): PerfGroup {
  const metrics = Object.fromEntries(METRICS.map(({ key: k }) => {
    const xs = rs.map(r => retOf(r, k, long)).filter((x): x is number => x != null);
    return [k, { avg: mean(xs), median: median(xs), n: xs.length, up: xs.filter(x => x > 0).length }];
  })) as Record<MetricKey, Metric>;
  return { key, label, n: rs.length, metrics, avgDiscount: mean(rs.map(disc).filter((x): x is number => x != null)) };
}

/** 일반 상장을 고른 요인으로 나눠 구간별 상장 후 수익률(확정공모가 대비)을 낸다. 대표주관은 딜이 많은 10곳, 섹터와 테마는 모두 */
export function performanceBy(records: IpoRecord[], factor: Factor, o: { from: number; to: number; today: string; long?: LongPrices; industry?: Record<string, string>; themes?: Record<string, string[]> }): PerfGroup[] {
  const rs = records.filter(r => r.listingType === 'general' && r.dates.listing && r.dates.listing <= o.today
    && Number(r.dates.listing.slice(0, 4)) >= o.from && Number(r.dates.listing.slice(0, 4)) <= o.to);
  if (factor === 'sector' || factor === 'theme') {
    const by = new Map<string, IpoRecord[]>();
    for (const r of rs) for (const k of factor === 'theme' ? o.themes?.[r.id] ?? [] : [sectorOf(o.industry?.[r.id]) ?? '미분류']) by.set(k, [...(by.get(k) ?? []), r]);
    return [...by].sort((a, b) => Number(a[0] === '미분류') - Number(b[0] === '미분류') || b[1].length - a[1].length || a[0].localeCompare(b[0], 'ko')).map(([k, xs]) => summarize(k, k, xs, o.long));
  }
  if (factor !== 'broker') return BUCKETS[factor].map(b => summarize(b.key, b.label, rs.filter(b.test), o.long));
  const by = new Map<string, IpoRecord[]>();
  for (const r of rs) for (const b of leadBrokers(r)) by.set(b, [...(by.get(b) ?? []), r]);
  return [...by].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'ko')).slice(0, 10).map(([b, xs]) => summarize(b, b, xs, o.long));
}
