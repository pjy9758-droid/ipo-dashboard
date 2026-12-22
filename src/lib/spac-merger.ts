import type { IpoRecord } from './types';
import { daysBetween } from './dates';

/** 스팩합병 1건 (DART 합병 증권신고서). 금액은 원 */
export interface Merger {
  co: string; spac: string; /** 합병 뒤 남는 법인: 스팩(존속합병) 또는 회사(소멸합병) */ keep: 'spac' | 'co';
  corpCode: string; stockCode?: string; rcept: string;
  coPrice?: number; spacPrice?: number; /** 사라지는 회사 1주에 주는 남는 회사 주식 수 */ ratio?: number;
  /** 합병가액 × 회사 발행주식수 */ value?: number; newShares?: number;
  board?: string; meeting?: string; merged?: string; /** 합병 신주 상장(예정)일 */ listing?: string; auditor?: string; /** 첫 신고서 접수일 */ filed?: string;
  /** 최근 종가와 상장주식수 (KRX) */ close?: number; closeDate?: string; shares?: number;
}

const key = (s: string) => s.normalize('NFKC').replace(/\(주\)|㈜|주식회사|\([A-Za-z][^)]*\)/g, '').replace(/[\s.·,&]/g, '').toLowerCase();
const iso = (rcept: string) => `${rcept.slice(0, 4)}-${rcept.slice(4, 6)}-${rcept.slice(6, 8)}`;

/** 스팩합병 회사에 합병 신고서 내용을 붙인다. 그 심사 청구 뒤 1년 반 안에 낸 신고서만 그 합병의 것으로 본다 */
export function applyMergers(records: IpoRecord[], mergers: Merger[], today: string): IpoRecord[] {
  const by = new Map<string, Merger[]>();
  for (const m of mergers) by.set(key(m.co), [...(by.get(key(m.co)) ?? []), m]);
  return records.map(r => {
    if (r.listingType !== 'spac_merger') return r;
    const from = r.dates.preReviewFiled;
    const m = [r.name, ...(r.formerNames ?? [])].flatMap(n => by.get(key(n)) ?? []).filter(x => !from || (iso(x.rcept) >= from && daysBetween(from, iso(x.rcept)) <= 550)).sort((a, b) => b.rcept.localeCompare(a.rcept))[0];
    if (!m) return r;
    const listing = r.dates.listing ?? (r.reviewOutcome === 'approved' ? m.listing : undefined);
    return { ...r, merger: m, corpCode: m.corpCode, ...(m.stockCode ? { stockCode: m.stockCode } : {}), links: { ...r.links, dart: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${m.rcept}` },
      dates: { ...r.dates, ...(listing ? { listing } : {}), registrationFiled: r.dates.registrationFiled ?? m.filed },
      ...(m.close && r.prices.latest == null && listing && listing <= today ? { prices: { ...r.prices, latest: m.close, latestDate: m.closeDate } } : {}) };
  });
}
