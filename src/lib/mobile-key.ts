import type { IpoRecord } from './types';
import { daysBetween } from './dates';
import { bandPosition, fmtComp, fmtMD, fmtYMD, fmtSignedPct, returnOf } from './format';

export interface MobileKey { main: string; label?: string; sub: string; more?: string; tone?: 'green' | 'red' | 'gray' | 'up' | 'down' }

const md = (d?: string) => (d ? fmtMD(d) : '—');
/** '12.22~23' (같은 달이면 끝은 날만) */
const span = (a?: string, b?: string) => (!a ? '—' : !b || b === a ? md(a) : a.slice(0, 7) === b.slice(0, 7) ? `${md(a)}~${Number(b.slice(8))}` : `${md(a)}~${md(b)}`);

/** '27.1.11~15' (연도까지) */
export const spanYMD = (a?: string, b?: string) => (a ? `${a.slice(2, 4)}.${span(a, b)}` : '');

/** '공모가 8,000원 (하단 미만)': 괄호는 희망공모가 안에서 정해진 자리 */
function priceText(r: IpoRecord): string {
  const pos = bandPosition(r);
  return `공모가 ${r.offer.finalPrice!.toLocaleString('ko-KR')}원${pos ? ` (${pos === '밴드 내' ? pos : pos.replace('밴드 ', '')})` : ''}`;
}

/** 휴대폰 홈 목록: 탭마다 가장 궁금한 숫자 하나 (나머지 칸은 휴대폰에서 숨김) */
export function mobileKey(r: IpoRecord, tab: string, today: string): MobileKey {
  const d = r.dates;
  // 심사 세 탭은 같은 틀: 굵은 줄은 그 탭에서 가장 궁금한 날짜, 아래는 관련 날짜 (심사 결과와 공모 대기의 만료일은 화면에서 한 줄 더)
  if (tab === 'review') return { main: `청구 ${fmtYMD(d.preReviewFiled)}`, sub: d.preReviewFiled ? `${daysBetween(d.preReviewFiled, today)}일째` : '' };
  if (tab === 'result' || tab === 'waiting') {
    const o = r.reviewOutcome;
    const label = o === 'rejected' ? '미승인' : o === 'withdrawn' ? '철회' : '승인';
    return { main: d.reviewResult ? `${label} ${fmtYMD(d.reviewResult)}` : label, sub: d.preReviewFiled ? `청구 ${fmtYMD(d.preReviewFiled)}` : '', tone: o === 'rejected' ? 'red' : o === 'withdrawn' ? 'gray' : 'green' };
  }
  if (tab === 'now') {
    // 청약이 끝난 곳: 상장일과 일반경쟁률. 공모가와 시총은 화면에서 아래 줄로 (기관경쟁률은 사용자 요청으로 뺌)
    if (r.results.retailCompetition != null) return { main: `상장 ${fmtYMD(d.listing)}`, sub: `일반경쟁률 ${fmtComp(r.results.retailCompetition)}` };
    // 스팩합병은 지난 날인지와 상관없이 늘 합병일이 위, 상장일이 아래
    if (r.listingType === 'spac_merger' && (r.merger?.merged || d.listing)) return { main: `합병 ${spanYMD(r.merger?.merged) || '미정'}`, sub: `상장 ${spanYMD(d.listing) || '미정'}` };
    const steps: [string, string | undefined, string | undefined][] = [
      ['수요예측', d.demandForecastStart, d.demandForecastEnd], ['청약', d.subscriptionStart, d.subscriptionEnd], ['상장', d.listing, undefined]];
    if (!steps.some(([, a]) => a)) return { main: '일정 미정', sub: '' };
    // 남은 일정을 차례로: 바로 다음 것은 굵게, 그다음은 아래 줄에. 상장일이 아직 없으면 미정이라고 적는다
    const [main, sub, more] = steps.filter(([k, a, b]) => k === '상장' || (a && (b ?? a) >= today)).map(([k, a, b]) => `${k} ${spanYMD(a, b) || '미정'}`);
    return { main, sub: sub ?? '', ...(more ? { more } : {}) };
  }
  const ret = returnOf(r, r.prices.latest ?? r.prices.firstDayClose);
  const label = ret != null ? { label: '공모가 대비' } : {};   // 상장일은 화면에서 기업명 아래에
  if (r.offer.finalPrice == null) return { main: fmtSignedPct(ret), ...label, sub: '' };   // 공모 없이 상장한 곳
  return { main: ret == null && d.listing === today ? '장 마감 후 반영' : fmtSignedPct(ret), ...label, sub: priceText(r), ...(ret != null && ret !== 0 ? { tone: ret > 0 ? 'up' as const : 'down' as const } : {}) };
}
