import type { IpoRecord } from './types';
import { brokerShort, leadBrokers } from './brokers';
import { SECTORS, sectorOf } from './sector';
import { daysBetween } from './dates';
import { THEMES, THEME_GROUPS, groupOf } from './themes';

/** 고른 기간 (연도, 양 끝 포함) */
export interface YearRange { from: number; to: number }
const inRange = (d: string | undefined, r: YearRange) => !!d && Number(d.slice(0, 4)) >= r.from && Number(d.slice(0, 4)) <= r.to;
const listedIn = (rs: IpoRecord[], r: YearRange) => rs.filter(x => x.listingType === 'general' && inRange(x.dates.listing, r));
const byLead = (rs: IpoRecord[]) => {
  const m = new Map<string, IpoRecord[]>();
  for (const r of rs) for (const b of leadBrokers(r)) m.set(b, [...(m.get(b) ?? []), r]);
  return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'ko'));
};
/** 표의 칸을 눌렀을 때 보여 줄 회사 (날짜 오름차순: 사용자 결정, 2026-12-29) */
export interface PickCo { id: string; name: string; market: IpoRecord['market']; brokers: string }
const oldestFirst = (rs: IpoRecord[]) => [...rs].sort((a, b) => (a.dates.listing ?? '').localeCompare(b.dates.listing ?? '', 'ko'));
const toCo = (r: IpoRecord): PickCo => ({ id: r.id, name: r.name, market: r.market, brokers: leadBrokers(r).join('·') });
const groupCos = (rs: IpoRecord[], keysOf: (r: IpoRecord) => string[]) => {
  const out: Record<string, PickCo[]> = {};
  for (const r of oldestFirst(rs)) for (const k of keysOf(r)) (out[k] ??= []).push(toCo(r));
  return out;
};
/** 딜 많은 증권사 n곳 (어느 증권사도 따로 붙이지 않는다) */
const topN = <T,>(xs: [string, T][], n = 20) => xs.slice(0, n);
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** 주관사별 업종 전문성: 대표주관한 일반 상장을 섹터로 나눈 건수. 딜이 많은 증권사 20곳, 딜이 많은 섹터부터 */
export function sectorExpertise(records: IpoRecord[], codes: Record<string, string>, range: YearRange) {
  const rs = listedIn(records, range);
  const sec = (r: IpoRecord) => sectorOf(codes[r.id]) ?? '기타';
  const totals = new Map<string, number>();
  for (const r of rs) totals.set(sec(r), (totals.get(sec(r)) ?? 0) + 1);
  const sectors: string[] = [...SECTORS].filter(s => totals.get(s)).sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0) || SECTORS.indexOf(a as never) - SECTORS.indexOf(b as never));
  const rows = topN(byLead(rs)).map(([broker, xs]) => {
    const cells: Record<string, number> = {};
    for (const r of xs) cells[sec(r)] = (cells[sec(r)] ?? 0) + 1;
    const top = Object.entries(cells).filter(([s]) => s !== '기타').sort((a, b) => b[1] - a[1] || sectors.indexOf(a[0]) - sectors.indexOf(b[0]))[0]?.[0];
    return { broker, total: xs.length, cells, top, companies: groupCos(xs, r => [sec(r)]) };
  });
  const totalCells = Object.fromEntries(sectors.map(x => [x, totals.get(x)!]));
  return { sectors, rows, totals: { total: rs.length, cells: totalCells, companies: groupCos(rs, r => [sec(r)]) } };
}

/** 테마별 딜 수와 대표주관 순위. 불러올 때 회사마다 대표 테마 하나로 정해진다. themes: 회사 id → 테마 (수집 전 회사는 없음) */
export function themeExpertise(records: IpoRecord[], themes: Record<string, string[]>, range: YearRange) {
  const rs = listedIn(records, range);
  const covered = rs.filter(r => themes[r.id]?.some(t => groupOf(t)));
  const rows = THEMES.map(theme => {
    const xs = covered.filter(r => themes[r.id].includes(theme));
    return { theme, group: groupOf(theme)!, deals: xs.length, ranks: byLead(xs).map(([broker, ys]) => ({ broker, n: ys.length,
      companies: oldestFirst(ys).map(r => ({ id: r.id, name: r.name })) })) };
  }).filter(r => r.deals).sort((a, b) => b.deals - a.deals || THEMES.indexOf(a.theme) - THEMES.indexOf(b.theme));
  return { rows, covered: covered.length, listed: rs.length };
}

/** 테마별을 섹터별처럼: 증권사 × 테마 (group을 주면 '전체'는 테마 분야, 그 밖은 그 분야의 테마). 칸에는 그 회사들 (날짜 오름차순: 사용자 결정, 2026-12-29) */
export function themeMatrix(records: IpoRecord[], themes: Record<string, string[]>, range: YearRange, group?: string) {
  const rs = listedIn(records, range);
  const covered = rs.filter(r => themes[r.id]?.some(t => groupOf(t)));
  const colsOf = (r: IpoRecord) => [...new Set(group === undefined ? themes[r.id].filter(t => groupOf(t)) : group === '전체' ? themes[r.id].map(t => groupOf(t)!).filter(Boolean) : themes[r.id].filter(t => groupOf(t) === group))];
  const order = group === '전체' ? THEME_GROUPS.map(g => g.group) : THEMES;
  const xs = covered.filter(r => colsOf(r).length);
  const totals = new Map<string, number>();
  for (const r of xs) for (const c of colsOf(r)) totals.set(c, (totals.get(c) ?? 0) + 1);
  const cols = [...totals.keys()].sort((a, b) => (totals.get(b)! - totals.get(a)!) || order.indexOf(a) - order.indexOf(b));
  const rows = topN(byLead(xs)).map(([broker, ys]) => {
    const cells = groupCos(ys, colsOf);
    const top = Object.entries(cells).sort((a, b) => b[1].length - a[1].length || cols.indexOf(a[0]) - cols.indexOf(b[0]))[0]?.[0];
    return { broker, total: ys.length, cells, top };
  });
  return { cols, rows, totals: { total: xs.length, cells: Object.fromEntries(cols.map(c => [c, totals.get(c)!])), companies: groupCos(xs, colsOf) }, covered: covered.length, listed: rs.length };
}

export const SIZE_BANDS = [
  { key: 's', label: '300억 이하', test: (a: number) => a <= 300e8 },
  { key: 'm', label: '300억~1,000억', test: (a: number) => a > 300e8 && a < 1000e8 },
  { key: 'l', label: '1,000억 이상', test: (a: number) => a >= 1000e8 },
];
/** 공모 규모 구간별 주관사 점유율. 건수는 공동주관 각자 1건, 공모금액은 공동주관끼리 똑같이 나눈다 */
export function sizeShare(records: IpoRecord[], range: YearRange) {
  const rs = listedIn(records, range).filter(r => r.offer.amountKrw != null);
  return SIZE_BANDS.map(b => {
    const xs = rs.filter(r => b.test(r.offer.amountKrw!));
    const amount = xs.reduce((a, r) => a + r.offer.amountKrw!, 0);
    const ranks = byLead(xs).map(([broker, ys]) => {
      const amt = ys.reduce((a, r) => a + r.offer.amountKrw! / leadBrokers(r).length, 0);
      return { broker, n: ys.length, share: ys.length / xs.length, amount: amt, amountShare: amount ? amt / amount : 0 };
    });
    return { key: b.key, label: b.label, deals: xs.length, amount, median: median(xs.map(r => r.offer.amountKrw!)), ranks };
  });
}

/** 상장주선인별 예비심사 결과 (결과 나온 날 기준). 승인율 = 승인 ÷ (승인 + 미승인 + 철회), 심사 청구 순위와 같은 기준. 철회율 = 철회 ÷ 전체 */
export function approvalRates(records: IpoRecord[], range: YearRange) {
  const m = new Map<string, { approved: number; rejected: number; withdrawn: number }>();
  for (const r of records) {
    if (!r.reviewOutcome || !inRange(r.dates.reviewResult, range) || !r.preReview?.sponsors.length) continue;
    for (const sp of new Set(r.preReview.sponsors.map(brokerShort))) {
      const c = m.get(sp) ?? { approved: 0, rejected: 0, withdrawn: 0 };
      c[r.reviewOutcome]++;
      m.set(sp, c);
    }
  }
  return [...m].map(([broker, c]) => {
    const total = c.approved + c.rejected + c.withdrawn;
    return { broker, total, ...c, approvalRate: c.approved / total, withdrawalRate: c.withdrawn / total };
  }).sort((a, b) => b.total - a.total || a.broker.localeCompare(b.broker, 'ko'))
    .slice(0, 20);
}

/** 단계별 걸린 날의 중간값 (상장한 해 기준): 청구→심사 결과, 결과→신고서, 신고서→상장, 청구→상장. 전체 먼저, 그다음 딜이 많은 증권사 20곳 */
export function durations(records: IpoRecord[], range: YearRange) {
  const rs = listedIn(records, range);
  const gap = (a?: string, b?: string) => (a && b && b >= a ? daysBetween(a, b) : undefined);
  const row = (broker: string, xs: IpoRecord[]) => {
    const pick = (f: (r: IpoRecord) => number | undefined) => median(xs.map(f).filter((x): x is number => x != null));
    return { broker, n: xs.length,
      review: pick(r => gap(r.dates.preReviewFiled, r.dates.reviewResult)),
      toFiling: pick(r => gap(r.dates.reviewResult, r.dates.registrationFiled)),
      toListing: pick(r => gap(r.dates.registrationFiled, r.dates.listing)),
      total: pick(r => gap(r.dates.preReviewFiled, r.dates.listing)) };
  };
  return [row('전체', rs), ...topN(byLead(rs)).map(([b, xs]) => row(b, xs))];
}
