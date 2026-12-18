import type { IpoRecord } from './types';
import { brokerShort, leadBrokers } from './brokers';
import { SECTORS, sectorOf } from './sector';
import { daysBetween } from './dates';

/** 고른 기간 (연도, 양 끝 포함) */
export interface YearRange { from: number; to: number }
const inRange = (d: string | undefined, r: YearRange) => !!d && Number(d.slice(0, 4)) >= r.from && Number(d.slice(0, 4)) <= r.to;
const listedIn = (rs: IpoRecord[], r: YearRange) => rs.filter(x => x.listingType === 'general' && inRange(x.dates.listing, r));
const byLead = (rs: IpoRecord[]) => {
  const m = new Map<string, IpoRecord[]>();
  for (const r of rs) for (const b of leadBrokers(r)) m.set(b, [...(m.get(b) ?? []), r]);
  return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
};
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** 주관사별 업종 전문성: 대표주관한 일반 상장을 섹터로 나눈 건수. 딜이 많은 증권사 12곳, 딜이 많은 섹터부터 */
export function sectorExpertise(records: IpoRecord[], codes: Record<string, string>, range: YearRange) {
  const rs = listedIn(records, range);
  const sec = (r: IpoRecord) => sectorOf(codes[r.id]) ?? '기타';
  const totals = new Map<string, number>();
  for (const r of rs) totals.set(sec(r), (totals.get(sec(r)) ?? 0) + 1);
  const sectors: string[] = [...SECTORS].filter(s => totals.get(s)).sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0) || SECTORS.indexOf(a as never) - SECTORS.indexOf(b as never));
  const rows = byLead(rs).slice(0, 12).map(([broker, xs]) => {
    const cells: Record<string, number> = {};
    for (const r of xs) cells[sec(r)] = (cells[sec(r)] ?? 0) + 1;
    const top = Object.entries(cells).filter(([s]) => s !== '기타').sort((a, b) => b[1] - a[1] || sectors.indexOf(a[0]) - sectors.indexOf(b[0]))[0]?.[0];
    return { broker, total: xs.length, cells, top };
  });
  return { sectors, rows };
}

export const SIZE_BANDS = [
  { key: 's', label: '300억 이하', test: (a: number) => a <= 300e8 },
  { key: 'm', label: '300억~1,000억', test: (a: number) => a > 300e8 && a < 1000e8 },
  { key: 'l', label: '1,000억 이상', test: (a: number) => a >= 1000e8 },
];
/** 공모 규모 구간별 주관사 점유율 (딜 건수 기준, 공동주관은 각자 1건) */
export function sizeShare(records: IpoRecord[], range: YearRange) {
  const rs = listedIn(records, range).filter(r => r.offer.amountKrw != null);
  return SIZE_BANDS.map(b => {
    const xs = rs.filter(r => b.test(r.offer.amountKrw!));
    return { key: b.key, label: b.label, deals: xs.length, ranks: byLead(xs).map(([broker, ys]) => ({ broker, n: ys.length, share: ys.length / xs.length })) };
  });
}

/** 상장주선인별 예비심사 결과 (결과 나온 날 기준). 승인율 = 승인 ÷ (승인 + 미승인), 철회율 = 철회 ÷ 전체 */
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
    return { broker, total, ...c, approvalRate: c.approved + c.rejected ? c.approved / (c.approved + c.rejected) : null, withdrawalRate: c.withdrawn / total };
  }).sort((a, b) => b.total - a.total || a.broker.localeCompare(b.broker)).slice(0, 15);
}

/** 단계별 걸린 날의 중간값 (상장한 해 기준): 청구→심사 결과, 결과→신고서, 신고서→상장, 청구→상장. 전체 먼저, 그다음 딜이 많은 증권사 12곳 */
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
  return [row('전체', rs), ...byLead(rs).slice(0, 12).map(([b, xs]) => row(b, xs))];
}
