import type { IpoRecord } from './types';
import { addDays } from './dates';

export interface AdminExtras {
  themes: Record<string, string[]>;
  industry: Record<string, string>;
  disclosures: Record<string, { through: string; n: number }>;
}
export interface Coverage { label: string; filled: number; total: number }
export interface Gap { id: string; name: string; listing: string; missing: string[] }
export interface AdminStats { asOf: string; total: number; listed: number; byType: Record<string, number>; coverage: Coverage[]; gaps: Gap[] }

type Check = [label: string, has: (r: IpoRecord, x: AdminExtras) => boolean];
const CHECKS: Check[] = [
  ['확정공모가', r => r.offer.finalPrice != null],
  ['기관경쟁률', r => r.results.institutionalCompetition != null],
  ['일반경쟁률', r => r.results.retailCompetition != null],
  ['밸류에이션', r => r.offer.valuation != null],
  ['재무제표', r => (r.statements?.length ?? 0) > 0],
  ['현재가', r => r.prices.latest != null],
  ['업종 코드', (r, x) => x.industry[r.id] != null],
  ['테마', (r, x) => (x.themes[r.id]?.length ?? 0) > 0],
  ['공시 10년치', (r, x) => x.disclosures[r.id] != null],
];
/** 비어 있으면 보충이 필요한 핵심 칸 */
const KEY = new Set(['확정공모가', '기관경쟁률', '일반경쟁률', '밸류에이션', '재무제표']);

/** 관리자 페이지: 데이터가 얼마나 채워졌는지 (2016년 이후 일반·스팩합병 상장 기준) */
export function adminStats(records: IpoRecord[], x: AdminExtras, today: string): AdminStats {
  const byType: Record<string, number> = {};
  for (const r of records) byType[r.listingType] = (byType[r.listingType] ?? 0) + 1;
  const listed = records.filter(r => (r.listingType === 'general' || r.listingType === 'spac_merger') && (r.dates.listing ?? '') >= '2016' && r.dates.listing! <= today);
  const coverage = CHECKS.map(([label, has]) => ({ label, filled: listed.filter(r => has(r, x)).length, total: listed.length }));
  const since = addDays(today, -730);
  const gaps = listed
    .filter(r => r.listingType === 'general' && r.dates.listing! >= since)
    .map(r => ({ id: r.id, name: r.name, listing: r.dates.listing!, missing: CHECKS.filter(([l, has]) => KEY.has(l) && !has(r, x)).map(([l]) => l) }))
    .filter(g => g.missing.length >= 2)
    .sort((a, b) => b.listing.localeCompare(a.listing, 'ko'));
  return { asOf: today, total: records.length, listed: listed.length, byType, coverage, gaps };
}
