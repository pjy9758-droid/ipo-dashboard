import type { IpoRecord } from './types';
import { currentStage } from './stage';
import { STAGE_LABEL, bandPosition, fmtMD, fmtYMD, fmtSignedPct, returnOf } from './format';

export interface MobileKey { main: string; label?: string; sub: string; more?: string; tone?: 'green' | 'red' | 'gray' | 'up' | 'down' }

const md = (d?: string) => (d ? fmtMD(d) : '—');
/** '12.22~23' (같은 달이면 끝은 날만) */
const span = (a?: string, b?: string) => (!a ? '—' : !b || b === a ? md(a) : a.slice(0, 7) === b.slice(0, 7) ? `${md(a)}~${Number(b.slice(8))}` : `${md(a)}~${md(b)}`);

/** '27.1.11~15' (연도까지) */
export const spanYMD = (a?: string, b?: string) => (a ? `${a.slice(2, 4)}.${span(a, b)}` : '');

/** '공모가 8,000원 (하단 미만)': 괄호는 희망공모가 안에서 정해진 자리 */
export function priceText(r: IpoRecord): string {
  const pos = bandPosition(r);
  return `공모가 ${r.offer.finalPrice!.toLocaleString('ko-KR')}원${pos ? ` (${pos === '밴드 내' ? pos : pos.replace('밴드 ', '')})` : ''}`;
}

export interface OfferStep { label: string; when: string; state: 'done' | 'next' | 'ahead' }

/** 공모 일정 세 단계. 청약이 끝났거나 일정이 아직 하나도 없으면 없음 */
export function offerSteps(r: IpoRecord, today: string): OfferStep[] | undefined {
  const d = r.dates, last = d.subscriptionEnd ?? d.subscriptionStart;
  if (r.listingType === 'spac_merger' || r.results.retailCompetition != null || (last && last < today) || !(last || d.demandForecastStart)) return undefined;
  const steps = [['수요예측', d.demandForecastStart, d.demandForecastEnd], ['청약', d.subscriptionStart, d.subscriptionEnd], ['상장', d.listing, undefined]] as const;
  const next = steps.findIndex(([, a, b]) => !a || (b ?? a) >= today);
  return steps.map(([label, a, b], i) => ({ label, when: spanYMD(a, b) || '미정', state: i < next ? 'done' : i === next ? 'next' : 'ahead' }));
}

/** 승인 뒤에 있었던 일과 그 날짜 (공모 철회는 날짜를 모른다). 아직 공모를 기다리면 없음 */
export function sinceApproval(r: IpoRecord, today: string): { label: string; date?: string } | undefined {
  const st = currentStage(r, today), d = r.dates;
  if (r.reviewOutcome !== 'approved' || st === 'approved') return undefined;
  if (r.offerWithdrawn) return { label: '공모 철회' };
  return { label: STAGE_LABEL[st], date: st === 'listed' || st === 'listing_scheduled' ? d.listing : st === 'subscription' ? d.subscriptionStart : st === 'demand_forecast' ? d.demandForecastStart : d.registrationFiled };
}

/** 휴대폰 홈 목록: 탭마다 가장 궁금한 숫자 하나 (나머지 칸은 휴대폰에서 숨김) */
export function mobileKey(r: IpoRecord, tab: string, today: string): MobileKey {
  const d = r.dates;
  // 심사 세 탭은 같은 틀: 굵은 줄은 그 탭에서 가장 궁금한 날짜, 아래는 관련 날짜 (며칠째인지와 만료일은 화면에서 아래 막대에)
  if (tab === 'review') return { main: `청구 ${fmtYMD(d.preReviewFiled)}`, sub: '' };
  if (tab === 'result' || tab === 'waiting') {
    const o = r.reviewOutcome;
    const label = o === 'rejected' ? '미승인' : o === 'withdrawn' ? '철회' : '승인', since = tab === 'result' ? sinceApproval(r, today) : undefined;
    return { main: d.reviewResult ? `${label} ${fmtYMD(d.reviewResult)}` : label, sub: d.preReviewFiled ? `청구 ${fmtYMD(d.preReviewFiled)}` : '', ...(since ? { more: [since.label, since.date && fmtYMD(since.date)].filter(Boolean).join(' ') } : {}), tone: o === 'rejected' ? 'red' : o === 'withdrawn' ? 'gray' : 'green' };
  }
  if (tab === 'now') {
    // 스팩합병은 지난 날인지와 상관없이 늘 합병일이 위, 상장일이 아래
    if (r.listingType === 'spac_merger') return r.merger?.merged || d.listing ? { main: `합병 ${spanYMD(r.merger?.merged) || '미정'}`, sub: `상장 ${spanYMD(d.listing) || '미정'}` } : { main: '일정 미정', sub: '' };
    const { finalPrice: p, priceBandLow: lo, priceBandHigh: hi } = r.offer, won = (x: number) => x.toLocaleString('ko-KR');
    const band = lo && hi ? `${lo === hi ? won(lo) : `${won(lo)}~${won(hi)}`}원` : undefined, only = r.listingType === 'spac' && lo && !hi ? `${won(lo)}원` : undefined;
    // 청약이 끝날 때까지는 가격이 위 (날짜는 화면에서 아래 일정 막대에)
    if (offerSteps(r, today)) return p != null ? { label: '공모가', main: `${won(p)}원`, sub: bandPosition(r) ?? '' } : only ? { label: '공모가', main: only, sub: '' } : band ? { label: '희망공모가', main: band, sub: '' } : { main: '공모가 미정', sub: '' };
    const price = p != null ? priceText(r) : only ? `공모가 ${only}` : band ? `희망공모가 ${band}` : '';
    // 청약이 끝난 곳: 상장일과 공모가 (일반경쟁률은 화면에서 기업명 아래, 기관경쟁률은 사용자 요청으로 뺌)
    if (d.listing || d.subscriptionEnd) return { main: `상장 ${spanYMD(d.listing) || '미정'}`, sub: price || '공모가 미정' };
    return { main: '일정 미정', sub: price };
  }
  const ret = returnOf(r, r.prices.latest ?? r.prices.firstDayClose);
  const label = ret != null ? { label: '공모가 대비' } : {};   // 상장일은 화면에서 기업명 아래에
  if (r.offer.finalPrice == null) return { main: fmtSignedPct(ret), ...label, sub: '' };   // 공모 없이 상장한 곳
  return { main: ret == null && d.listing === today ? '장 마감 후 반영' : fmtSignedPct(ret), ...label, sub: priceText(r), ...(ret != null && ret !== 0 ? { tone: ret > 0 ? 'up' as const : 'down' as const } : {}) };
}
