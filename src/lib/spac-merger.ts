import type { IpoRecord, Profile } from './types';
import type { NowFin } from './now-multiples';
import { daysBetween } from './dates';

/** 스팩합병 1건 (DART 합병 증권신고서). 금액은 원 */
export interface Merger {
  co: string; spac: string; /** 합병 뒤 남는 법인: 스팩(존속합병) 또는 회사(소멸합병) */ keep: 'spac' | 'co';
  corpCode: string; stockCode?: string; rcept: string;
  coPrice?: number; spacPrice?: number; /** 사라지는 회사 1주에 주는 남는 회사 주식 수 */ ratio?: number;
  /** 합병가액 × 회사 발행주식수 */ value?: number; newShares?: number;
  board?: string; meeting?: string; merged?: string; /** 합병 신주 상장(예정)일 */ listing?: string; auditor?: string; /** 첫 신고서 접수일 */ filed?: string;
  /** 최근 종가와 상장주식수 (KRX) */ close?: number; closeDate?: string; shares?: number;
  /** 회사 개요 (DART 기업개황) */ info?: { ceo?: string; address?: string; homepage?: string; phone?: string; industry?: string; products?: string };
  /** 최근 사업보고서 실적, 백만원 */ fin?: NowFin;
  /** 합병 결정 공시에 적힌 회사의 최근 사업연도 실적, 백만원 */ last?: { revenue?: number; netIncome?: number; equity?: number };
}

/** KIND 예비심사 상세에서 읽은 상장일과 회사 개요 (청구 때 기준) */
export interface KindMerger { listing?: string; industry?: string; profile: Profile }

const key = (s: string) => s.normalize('NFKC').replace(/\(주\)|㈜|주식회사|\([A-Za-z][^)]*\)/g, '').replace(/[\s.·,&]/g, '').toLowerCase();
/** KIND와 신고서의 회사 이름이 다른 곳 (이사회 결의일 = 심사 청구일, 같은 주관사로 확인): KIND 이름 → 신고서 이름 */
const SAME: Record<string, string> = { 레이크머터리얼즈: '레이크머티리얼즈', 에스에이티이엔지: '에스에이티', 바이오포트: '바이오포트코리아', 알트: '에이엘티' };
const iso = (rcept: string) => `${rcept.slice(0, 4)}-${rcept.slice(4, 6)}-${rcept.slice(6, 8)}`;

/** 스팩합병 회사에 합병 신고서 내용을 붙인다. 그 심사 청구 뒤 1년 반 안에 낸 신고서만 그 합병의 것으로 본다 */
/** 상장사 정보에 남은 스팩의 업종과 빈 홈페이지는 버리고, 회사 가치가 비면 스팩 존속일 때 신주 × 스팩 합병가액(합병가액 × 회사 주식 수와 같은 값)으로 채운다 */
function tidy(m: Merger): Merger {
  const info = m.info && { ...m.info }, value = m.value ?? (m.keep === 'spac' && m.newShares && m.spacPrice ? m.newShares * m.spacPrice : undefined);
  if (info?.products && /^기업\s*인수|SPAC|스팩/.test(info.products)) delete info.products;
  if (info?.homepage && !info.homepage.includes('.')) delete info.homepage;
  return { ...m, ...(info ? { info } : {}), ...(value ? { value } : {}) };
}

export function applyMergers(records: IpoRecord[], mergers: Merger[], today: string, kind: Record<string, KindMerger> = {}): IpoRecord[] {
  const by = new Map<string, Merger[]>();
  for (const m of mergers) by.set(key(m.co), [...(by.get(key(m.co)) ?? []), m]);
  return records.map(src => {
    if (src.listingType !== 'spac_merger') return src;
    const k = kind[src.links.kind ?? ''], day = src.reviewOutcome === 'approved' ? k?.listing : undefined;
    const r: IpoRecord = !k ? src : { ...src, dates: { ...src.dates, ...(day ? { listing: day } : {}) }, profile: { ...k.profile, ...src.profile }, financials: { ...(k.industry ? { industry: k.industry } : {}), ...src.financials } };
    const from = r.dates.preReviewFiled;
    const m = [r.name, SAME[r.name] ?? r.name, ...(r.formerNames ?? [])].flatMap(n => by.get(key(n)) ?? []).filter(x => !from || (iso(x.rcept) >= from && daysBetween(from, iso(x.rcept)) <= 550)).sort((a, b) => b.rcept.localeCompare(a.rcept, 'ko'))[0];
    if (!m) return r;
    const ok = r.reviewOutcome === 'approved' ? m.listing : undefined, listing = day ?? r.dates.listing ?? ok;
    // KIND에 실적이 없으면 합병 결정 공시의 것으로
    const financials = m.last && r.financials?.revenue == null && r.financials?.netIncome == null ? { ...r.financials, ...m.last } : r.financials;
    return { ...r, merger: tidy(m), ...(financials ? { financials } : {}), corpCode: m.corpCode, ...(m.stockCode ? { stockCode: m.stockCode } : {}), links: { ...r.links, dart: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${m.rcept}` },
      dates: { ...r.dates, ...(listing ? { listing } : {}), registrationFiled: r.dates.registrationFiled ?? m.filed },
      ...(m.close && r.prices.latest == null && listing && listing <= today ? { prices: { ...r.prices, latest: m.close, latestDate: m.closeDate } } : {}) };
  });
}
