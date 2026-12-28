import type { IpoRecord } from '../../src/lib/types';
import type { DartListRow } from './dart';
import { daysBetween } from '../../src/lib/dates';
import { normalizeName } from '../normalize';

export interface Problem { name: string; what: string }

/** 화면의 기록을 다른 두 자료와 맞댄다. 수집 규칙과 따로 만든 검사라, 수집이 놓친 것을 여기서 잡는다 */
export function crossCheck(records: IpoRecord[], rows: DartListRow[], corps: { name: string; code?: string; listed: string }[], from: string): { filings: number; listings: number; problems: Problem[] } {
  const problems: Problem[] = [], same = (a: string, b: string) => normalizeName(a) === normalizeName(b);
  // 1. DART: 심사를 승인받은 회사가 청구 뒤에 낸, 철회하지 않은 신고서가 사이트에도 있는지
  const byCorp = new Map<string, DartListRow[]>();
  for (const r of [...rows].sort((a, b) => a.rceptNo.localeCompare(b.rceptNo))) byCorp.set(r.corpCode, [...(byCorp.get(r.corpCode) ?? []), r]);
  let filings = 0;
  for (const list of byCorp.values()) {
    const first = list.filter((r, i) => /^(\[첨부(추가|정정)\])?증권신고서\((지분증권|증권예탁증권)\)$/.test(r.reportName.replace(/\s/g, '')) && !list.slice(i + 1).some(x => x.reportName.includes('철회신고서')));
    if (!first.length) continue;
    const mine = records.filter(r => r.dates.preReviewFiled && r.listingType !== 'spac_merger' && (r.corpCode === list[0].corpCode || same(r.name, list[0].name)));
    if (!mine.length) continue;
    filings++;
    for (const r of mine) {
      const f = first.find(x => x.filed >= r.dates.preReviewFiled!);
      if (f && r.reviewOutcome === 'approved' && !r.dates.registrationFiled && !r.dates.listing) problems.push({ name: r.name, what: `신고서 ${f.filed} 제출(DART), 사이트에는 없음` });
    }
  }
  // 2. 거래소 상장법인 목록: 상장한 회사가 사이트에도 있는지, 상장일이 맞는지 (합병 상장은 며칠 다르게 적히기도 한다)
  const fresh = corps.filter(c => c.listed >= from), listed = records.filter(r => r.dates.listing);
  for (const c of fresh) {
    const mine = listed.filter(r => (c.code && r.stockCode === c.code) || same(r.name, c.name));
    if (!mine.length) problems.push({ name: c.name, what: `${c.listed} 상장(거래소), 사이트에는 없음` });
    else if (!mine.some(r => Math.abs(daysBetween(r.dates.listing!, c.listed)) <= 7)) problems.push({ name: c.name, what: `상장일 거래소 ${c.listed}, 사이트 ${mine.map(r => r.dates.listing).join(', ')}` });
  }
  return { filings, listings: fresh.length, problems };
}

/** 화면에 나가는 값끼리 앞뒤가 맞는지. 출처 원문의 오타나 잘못 읽은 값은 다른 목록과 맞대도 안 보여서 따로 본다 */
export function checkValues(records: IpoRecord[], from: string): Problem[] {
  const problems: Problem[] = [], seen = new Map<string, string>();
  for (const r of records) {
    const { dates: d, offer: o } = r, add = (what: string) => problems.push({ name: r.name, what });
    if ((d.listing ?? d.registrationFiled ?? '') < from || r.listingType === 'spac_merger' || r.offerWithdrawn) continue;
    if (d.listing) { const k = `${normalizeName(r.name)}|${d.listing}`; if (seen.has(k)) add(`${d.listing} 상장이 두 번 실림`); seen.set(k, r.id); }
    const line = [d.registrationFiled, d.demandForecastStart, d.demandForecastEnd, d.subscriptionStart, d.subscriptionEnd, d.payment, d.listing].filter((x): x is string => !!x);
    const at = line.findIndex((x, i) => i > 0 && x < line[i - 1]);
    if (at > 0) add(`날짜 순서가 어긋남 (${line[at - 1]} 다음에 ${line[at]})`);
    if (d.demandForecastStart && d.subscriptionStart && daysBetween(d.demandForecastStart, d.subscriptionStart) > 45) add(`수요예측 날짜가 청약과 ${daysBetween(d.demandForecastStart, d.subscriptionStart)}일 떨어짐`);
    const { finalPrice: p, amountKrw: a, shares: n, priceBandLow: lo, priceBandHigh: hi } = o;
    if (p && a && n && (a / p / n > 1.5 || a / p / n < 0.5)) add(`공모금액 ${a}원이 주식수 ${n} × 공모가 ${p}와 다름`);
    if (lo && hi && (lo > hi || hi > lo * 2)) add(`희망가 ${lo}~${hi}원`);
    const al = o.allotment, sum = (i: 0 | 1) => [al?.employee, al?.institution, al?.retail].reduce((t, g) => t + (g?.pct[i] ?? 0), 0);
    if (al && (sum(0) > 101 || sum(1) < 95)) add(`배정 비율 합 ${sum(0) === sum(1) ? sum(0).toFixed(1) : `${sum(0).toFixed(1)}~${sum(1).toFixed(1)}`}%`);
  }
  return problems;
}
