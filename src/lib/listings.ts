import { fmtYMD } from '@/lib/format';
import { bandMix, type BandMix } from './pricing';
import { latestFinancials } from './financials';
import type { IpoRecord, ListingType, Market } from './types';
import { leadBrokers } from './brokers';
import { daysBetween } from './dates';
import { DASH, MARKET_LABEL, TYPE_LABEL, trackLabel, returnOf, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtMil, bandPosition, valuationText } from './format';
import { median as medianOf } from './pricing';

export interface ListFilter { /** 한 해, 여러 해, 전체(null) */ year: number | number[] | null; markets: Market[]; types: ListingType[]; broker: string; q: string }

const inYear = (d: string, y: ListFilter['year']) => y === null || [y].flat().includes(Number(d.slice(0, 4)));

/** 상장일이 그 해(null이면 전체)이고 오늘 이전인 회사. 시장·유형·대표주관사·회사명 검색. 상장일 늦은 순 */
export function listedRows(records: IpoRecord[], f: ListFilter, today: string): IpoRecord[] {
  const q = f.q.trim();
  return records.filter(r => {
    const d = r.dates.listing;
    if (!d || d > today || !inYear(d, f.year)) return false;
    if (f.markets.length && !f.markets.includes(r.market)) return false;
    if (f.types.length && !f.types.includes(r.listingType)) return false;
    if (f.broker && !leadBrokers(r).includes(f.broker)) return false;
    if (q && !r.name.includes(q)) return false;
    return true;
  }).sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!, 'ko'));
}

export type ReviewKind = 'rejected' | 'withdrawn' | 'offerWithdrawn';
export const REVIEW_KIND_LABEL: Record<ReviewKind, string> = { rejected: '미승인', withdrawn: '심사 철회', offerWithdrawn: '공모 철회' };
export interface ReviewRow { r: IpoRecord; kind: ReviewKind; date: string; days?: number }

/** 미승인·심사 철회(결과일 기준)와 공모 철회(철회신고서를 낸 날 기준). 필터는 상장 보기와 같다 */
export function reviewRows(records: IpoRecord[], f: ListFilter, today: string): ReviewRow[] {
  const q = f.q.trim();
  const out: ReviewRow[] = [];
  for (const r of records) {
    let kind: ReviewKind | undefined; let date: string | undefined;
    if (r.offerWithdrawn && r.dates.registrationFiled) { kind = 'offerWithdrawn'; date = r.withdrawals?.[0]?.date ?? r.dates.registrationFiled; }
    else if ((r.reviewOutcome === 'rejected' || r.reviewOutcome === 'withdrawn') && r.dates.reviewResult) { kind = r.reviewOutcome; date = r.dates.reviewResult; }
    if (!kind || !date || date > today || !inYear(date, f.year)) continue;
    if (f.markets.length && !f.markets.includes(r.market)) continue;
    if (f.types.length && !f.types.includes(r.listingType)) continue;
    if (f.broker && !leadBrokers(r).includes(f.broker)) continue;
    if (q && !r.name.includes(q)) continue;
    const pf = r.dates.preReviewFiled, rr = r.dates.reviewResult;
    out.push({ r, kind, date, ...(pf && rr ? { days: daysBetween(pf, rr) } : {}) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date, 'ko'));
}

const ret = returnOf;
const eok = (x?: number) => (x == null ? DASH : `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`);

export interface Column {
  key: string; label: string; numeric: boolean; tone?: 'signed';
  value: (r: IpoRecord) => number | string | undefined;
  format: (r: IpoRecord) => string;
}
const num = (key: string, label: string, value: (r: IpoRecord) => number | undefined, fmt: (x?: number) => string, tone?: 'signed'): Column =>
  ({ key, label, numeric: true, tone, value, format: r => fmt(value(r)) });
const txt = (key: string, label: string, value: (r: IpoRecord) => string | undefined): Column =>
  ({ key, label, numeric: false, value, format: r => value(r) ?? DASH });

/** 고를 수 있는 항목. 회사명은 항상 보인다 */
export const COLUMNS: Column[] = [
  { ...txt('listing', '상장일', r => r.dates.listing), format: r => fmtYMD(r.dates.listing) },   // 정렬은 원래 날짜로
  txt('market', '시장', r => MARKET_LABEL[r.market]),
  txt('track', '트랙', r => trackLabel(r) ?? DASH),
  txt('type', '유형', r => TYPE_LABEL[r.listingType]),
  txt('broker', '주관사', r => leadBrokers(r).join(', ') || undefined),
  num('price', '확정공모가', r => r.offer.finalPrice, x => (x == null ? DASH : fmtWon(x))),
  txt('band', '밴드 위치', r => bandPosition(r)?.replace('밴드 ', '')),
  txt('valuation', '밸류에이션', r => { const v = valuationText(r.offer.valuation, r.offer.finalPrice, r.offer); if (!v) return DASH; const [mult, disc] = v.sub.split('\n'); return [[v.main, mult].filter(Boolean).join(' '), disc].filter(Boolean).join('\n'); }),
  num('amount', '공모금액', r => r.offer.amountKrw, eok),
  num('institutional', '기관경쟁률', r => r.results.institutionalCompetition, fmtComp),
  num('lockup', '확약 비율', r => r.results.lockupRatio, x => fmtPct(x, 2)),
  num('retail', '일반경쟁률', r => r.results.retailCompetition, fmtComp),
  num('firstDay', '첫날 수익률', r => ret(r, r.prices.firstDayClose), fmtSignedPct, 'signed'),
  num('month1', '1개월 수익률', r => ret(r, r.prices.month1), fmtSignedPct, 'signed'),
  num('current', '현재 수익률', r => ret(r, r.prices.latest), fmtSignedPct, 'signed'),
  num('revenue', '매출액', r => latestFinancials(r)?.revenue, fmtMil),
  num('netIncome', '순이익', r => latestFinancials(r)?.netIncome, fmtMil, 'signed'),
];
export const DEFAULT_COLUMNS = ['listing', 'market', 'track', 'broker', 'price', 'band', 'valuation', 'amount', 'institutional', 'retail', 'lockup', 'firstDay', 'current'];

/** 항목으로 정렬. 값이 없는 회사는 방향과 상관없이 맨 뒤 */
export function sortRows(rows: IpoRecord[], key: string, dir: 'asc' | 'desc'): IpoRecord[] {
  const c = COLUMNS.find(x => x.key === key);
  if (!c) return rows;
  const k = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = c.value(a), y = c.value(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return k * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko'));
  });
}

/** 숫자 항목의 평균 (값이 있는 회사만). mid면 중간값 */
export function averages(rows: IpoRecord[], keys: string[], mid = false): Record<string, number | undefined> {
  const out: Record<string, number | undefined> = {};
  for (const key of keys) {
    const c = COLUMNS.find(x => x.key === key);
    if (!c?.numeric) continue;
    const vs = rows.map(c.value).filter((v): v is number => typeof v === 'number');
    out[key] = !vs.length ? undefined : mid ? medianOf(vs)! : vs.reduce((a, b) => a + b, 0) / vs.length;
  }
  return out;
}

export interface MonthCount { month: number; count: number; amount: number; band: BandMix }
/** 월별 상장 건수와 공모금액 (1~12월, 상장일 기준) */
export function monthlyListings(rows: IpoRecord[]): MonthCount[] {
  const out: MonthCount[] = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, count: 0, amount: 0, band: bandMix([]) }));
  const byMonth: IpoRecord[][] = Array.from({ length: 12 }, () => []);
  for (const r of rows) {
    const m = Number(r.dates.listing?.slice(5, 7));
    if (!m) continue;
    out[m - 1].count++;
    out[m - 1].amount += r.offer.amountKrw ?? 0;
    byMonth[m - 1].push(r);
  }
  for (const o of out) o.band = bandMix(byMonth[o.month - 1]);
  return out;
}
