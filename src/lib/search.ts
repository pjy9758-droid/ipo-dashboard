import type { IpoRecord } from './types';
import { MARKET_LABEL, STAGE_LABEL } from './format';
import { currentStage } from './stage';
import { brokersByName, leadBrokers } from './brokers';

/** 검색 한 줄: 회사 id, 이름, 시장, 지금 단계, 기준일(상장일·신고서·청구일 순), 대표주관사, 스팩이면 sp */
export interface SearchItem { id: string; n: string; m: string; s: string; d: string; b: string[]; sp?: 1; f?: string[] }

export function buildSearchIndex(records: IpoRecord[], today: string): SearchItem[] {
  return records.map(r => ({
    id: r.id, n: r.name, m: MARKET_LABEL[r.market] ?? '', s: STAGE_LABEL[currentStage(r, today)],
    d: r.dates.listing ?? r.dates.registrationFiled ?? r.dates.preReviewFiled ?? '', b: leadBrokers(r),
    ...(r.listingType === 'spac' ? { sp: 1 as const } : {}),
    ...(r.formerNames?.length ? { f: r.formerNames } : {}),
  }));
}

const norm = (x: string) => x.normalize('NFKC').replace(/\s|\(주\)|㈜|주식회사/g, '').toLowerCase();

/** 이름이 검색어로 시작 → 이름에 들어 있음 → 대표주관사에 들어 있음 순, 스팩은 맨 뒤. 같은 순위면 최근 것부터 */
export function searchCompanies(index: SearchItem[], q: string, limit = 8): SearchItem[] {
  const k = norm(q);
  if (!k) return [];
  const firms = brokersByName(q);
  const rank = (x: SearchItem) => { const n = norm(x.n); return n.startsWith(k) ? 0 : n.includes(k) || x.f?.some(f => norm(f).includes(k)) ? 1 : x.b.some(b => norm(b).includes(k) || firms.includes(b)) ? 2 : -1; };
  const order = (x: SearchItem) => { const r = rank(x); return r < 0 ? r : r + (x.sp ? 10 : 0); };
  return index.map(x => ({ x, r: order(x) })).filter(o => o.r >= 0)
    .sort((a, b) => a.r - b.r || b.x.d.localeCompare(a.x.d, 'ko') || a.x.n.localeCompare(b.x.n, 'ko'))
    .slice(0, limit).map(o => o.x);
}
