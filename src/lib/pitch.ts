import type { IpoRecord, Market } from './types';
import { appliedDiscount, canonModel, offerBase, returnOf } from './format';
import { groupOf, KEYWORDS, THEMES } from './themes';
import { leadBrokers } from './brokers';
import { aboveBandRatio, medianInstitutionalCompetition } from './stats';

/** 유사 딜 조건. 금액은 억 원 */
export interface DealFilter { from: number; markets: Market[]; minAmount?: number; maxAmount?: number; q: string; themes?: string[] }
/** 회사 id → 테마와 한 줄 사업 요약 (증권신고서 사업의 개요) */
export type ThemeInfo = Record<string, { t: string[]; s?: string; b?: string }>;
export const EMPTY_DEAL_FILTER: DealFilter = { from: 2024, markets: [], q: '' };

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const applied = (r: IpoRecord) => appliedDiscount(r.offer.finalPrice, r.offer.valuation, r.offer);
const def = <T,>(xs: (T | undefined)[]) => xs.filter((x): x is T => x !== undefined);

/** 일반 상장 중 조건에 맞는 딜, 최근 상장 순 */
export function similarDeals(records: IpoRecord[], f: DealFilter, today: string, info: ThemeInfo = {}): IpoRecord[] {
  const q = f.q.trim();
  return records.filter(r => {
    const d = r.dates.listing;
    if (r.listingType !== 'general' || !d || d > today || Number(d.slice(0, 4)) < f.from) return false;
    if (f.markets.length && !f.markets.includes(r.market)) return false;
    const eok = r.offer.amountKrw != null ? r.offer.amountKrw / 1e8 : undefined;
    if (f.minAmount != null && !(eok != null && eok >= f.minAmount)) return false;
    if (f.maxAmount != null && !(eok != null && eok <= f.maxAmount)) return false;
    if (f.themes?.length && !info[r.id]?.t.some(t => f.themes!.includes(t))) return false;
    if (q && ![r.name, r.financials?.industry, r.profile?.mainProducts, info[r.id]?.s, ...(info[r.id]?.t ?? [])].some(t => t?.includes(q))) return false;
    return true;
  }).sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!, 'ko'));
}

/** 검색어가 회사 이름이면 그 회사: 이름이 같거나, 그 말로 시작하는 회사가 하나뿐일 때 (두 글자 이상) */
export function nameAnchor(records: IpoRecord[], q: string): IpoRecord | undefined {
  const k = q.replace(/\s/g, '').toLowerCase(); if (k.length < 2) return undefined;
  const key = (r: IpoRecord) => r.name.replace(/\s/g, '').toLowerCase(), pool = records.filter(r => r.listingType === 'general' && key(r).startsWith(k));
  const exact = pool.filter(r => key(r) === k), word = [...KEYWORDS, ...THEMES].some(x => x.replace(/\s/g, '').toLowerCase() === k);   // '아티스트', '영화' 같은 테마 낱말은 회사 이름이 아니다
  const hit = exact.length ? exact : !word && new Set(pool.map(key)).size === 1 ? pool : [];
  return [...hit].sort((a, b) => (b.dates.listing ?? '').localeCompare(a.dates.listing ?? '', 'ko') || (b.dates.preReviewFiled ?? '').localeCompare(a.dates.preReviewFiled ?? '', 'ko'))[0];
}

const ENOUGH = 5;
/** 찾는 회사와 비슷한 과거 딜: AI가 고른 딜 → 같은 테마 → 같은 업종. 5곳이 안 되면 같은 테마 묶음, 같은 분야까지. 시작 연도는 쓰지 않는다 (한 테마의 상장이 몇 해에 한 번뿐인 경우가 많다) */
export function relatedDeals(records: IpoRecord[], a: IpoRecord, f: DealFilter, today: string, info: ThemeInfo = {}, ai: { id: string; reason: string }[] = [], sectors: Record<string, string | undefined> = {}): { r: IpoRecord; why: string }[] {
  const pool = similarDeals(records, { ...f, q: '', from: 0 }, today, info).filter(r => r.id !== a.id && r.name !== a.name);
  const mine = info[a.id]?.t ?? [], ind = a.financials?.industry, groups = new Set(mine.map(groupOf).filter(Boolean));
  const out: { r: IpoRecord; why: string }[] = [], used = new Set<string>();
  const add = (r: IpoRecord | undefined, why: string | undefined) => { if (r && why && !used.has(r.id)) { used.add(r.id); out.push({ r, why }); } };
  for (const x of ai) add(pool.find(r => r.id === x.id), x.reason);
  for (const r of pool) { const t = info[r.id]?.t.find(x => mine.includes(x)); add(r, t && `같은 테마 ${t}`); }
  if (ind) for (const r of pool) add(r, r.financials?.industry === ind ? `같은 업종 ${ind}` : undefined);
  if (out.length < ENOUGH) for (const r of pool) { const t = info[r.id]?.t.find(x => groups.has(groupOf(x))); add(r, t && `같은 분야 ${groupOf(t)}`); }
  // 그래도 모자라면 같은 분야의 최근 상장으로 10곳까지
  const sec = sectors[a.id] === '기타' ? undefined : sectors[a.id];
  if (sec && out.length < ENOUGH) for (const r of pool) { if (out.length >= ENOUGH * 2) break; add(r, sectors[r.id] === sec ? `같은 분야 ${sec}` : undefined); }
  return out;
}

export interface DealSummary { count: number; medianDiscount: number | null; medianComp: number | null; avgFirstDay: number | null; aboveBand: number | null; belowOffer: number | null }

export function dealSummary(rows: IpoRecord[]): DealSummary {
  const cur = rows.filter(r => offerBase(r) && r.prices.latest);
  return {
    count: rows.length,
    medianDiscount: median(def(rows.map(applied))),
    medianComp: medianInstitutionalCompetition(rows),
    avgFirstDay: mean(def(rows.map(r => returnOf(r, r.prices.firstDayClose)))),
    aboveBand: aboveBandRatio(rows),
    belowOffer: cur.length ? cur.filter(r => r.prices.latest! < offerBase(r)!).length / cur.length : null,
  };
}

export interface ModelStat { model: string; count: number; medianMultiple: number | null; medianDiscount: number | null }

/** 밸류에이션 방법(PER, EV/EBITDA …)별 건수와 배수·할인율 가운데 값 */
export function modelStats(rows: IpoRecord[]): ModelStat[] {
  const g = new Map<string, IpoRecord[]>();
  for (const r of rows) { const m = r.offer.valuation && canonModel(r.offer.valuation.model); if (m) g.set(m, [...(g.get(m) ?? []), r]); }
  return [...g].map(([model, rs]) => ({
    model, count: rs.length,
    medianMultiple: median(def(rs.map(r => r.offer.valuation?.multiple))),
    medianDiscount: median(def(rs.map(applied))),
  })).sort((a, b) => b.count - a.count);
}

export interface BrokerStat extends DealSummary { broker: string; amount: number }

/** 고른 증권사들의 대표주관 실적. 공동 대표주관은 각 증권사에 모두 센다 */
export function brokerCompare(rows: IpoRecord[], brokers: string[]): BrokerStat[] {
  return brokers.map(b => {
    const rs = rows.filter(r => leadBrokers(r).includes(b));
    return { broker: b, amount: rs.reduce((a, r) => a + (r.offer.amountKrw ?? 0), 0), ...dealSummary(rs) };
  });
}
