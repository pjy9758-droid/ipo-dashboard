import type { IpoRecord } from './types';
import { daysBetween, addMonths } from './dates';
import { fmtComp, fmtMD, fmtYMD, fmtSignedPct, returnOf } from './format';

export interface MobileKey { main: string; sub: string; tone?: 'green' | 'red' | 'gray' | 'up' | 'down' }

const md = (d?: string) => (d ? fmtMD(d) : '—');
/** '12.22~23' (같은 달이면 끝은 날만) */
const span = (a?: string, b?: string) => (!a ? '—' : !b || b === a ? md(a) : a.slice(0, 7) === b.slice(0, 7) ? `${md(a)}~${Number(b.slice(8))}` : `${md(a)}~${md(b)}`);

/** 휴대폰 홈 목록: 탭마다 가장 궁금한 숫자 하나 (나머지 칸은 휴대폰에서 숨김) */
export function mobileKey(r: IpoRecord, tab: string, today: string): MobileKey {
  const d = r.dates;
  if (tab === 'review') return { main: d.preReviewFiled ? `${daysBetween(d.preReviewFiled, today)}일째` : '—', sub: `청구 ${fmtYMD(d.preReviewFiled)}` };
  if (tab === 'result') {
    const o = r.reviewOutcome;
    const label = o === 'rejected' ? '미승인' : o === 'withdrawn' ? '철회' : '승인';
    return { main: d.reviewResult ? `${label} ${md(d.reviewResult)}` : label, sub: d.preReviewFiled ? `청구 ${fmtYMD(d.preReviewFiled)}` : '', tone: o === 'rejected' ? 'red' : o === 'withdrawn' ? 'gray' : 'green' };
  }
  if (tab === 'waiting') {
    const exp = d.reviewResult ? addMonths(d.reviewResult, 6) : undefined;
    return { main: exp ? `만료 D-${daysBetween(today, exp)}` : '—', sub: `승인 ${fmtYMD(d.reviewResult)}` };
  }
  if (tab === 'now') {
    if (r.results.retailCompetition != null) return { main: fmtComp(r.results.retailCompetition), sub: `일반, 상장 ${md(d.listing)}` };
    const steps: [string, string | undefined, string | undefined][] = [
      ['수요예측', d.demandForecastStart, d.demandForecastEnd], ['청약', d.subscriptionStart, d.subscriptionEnd], ['상장', d.listing, undefined]];
    const next = steps.find(([, a, b]) => a && (b ?? a) >= today);
    return { main: next ? `${next[0]} ${span(next[1], next[2])}` : '일정 미정', sub: '다음 일정' };
  }
  const ret = returnOf(r, r.prices.latest ?? r.prices.firstDayClose);
  return { main: fmtSignedPct(ret), sub: `상장 ${md(d.listing)}`, ...(ret != null && ret !== 0 ? { tone: ret > 0 ? 'up' as const : 'down' as const } : {}) };
}
