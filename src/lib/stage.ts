import type { IpoRecord, Stage } from './types';
import { addDays, addMonths } from './dates';

/** 기록과 오늘 날짜(KST, YYYY-MM-DD)로 현재 단계를 판정한다. 위에서부터 처음 맞는 규칙. */
export function currentStage(r: IpoRecord, today: string): Stage {
  const d = r.dates;
  if (r.reviewOutcome === 'withdrawn' || r.offerWithdrawn) return 'withdrawn';   // 심사 철회 또는 공모 철회(철회신고서)
  if (r.reviewOutcome === 'rejected') return 'rejected';
  if (d.listing && d.listing <= today) return 'listed';
  if (d.subscriptionEnd && d.subscriptionEnd < today) return 'listing_scheduled';
  if (d.subscriptionStart && d.subscriptionStart <= today) return 'subscription';
  if (d.demandForecastStart && d.demandForecastStart <= today) return 'demand_forecast';
  if (r.merger?.merged && r.merger.merged < today) return 'listing_scheduled';   // 스팩합병: 합병을 마치고 상장만 남았다
  if (d.registrationFiled) return 'filed';
  // 공모 없이 상장일만 있는 경우(이전상장 등). KIND는 신고서 단계부터 상장예정일을 채우므로 공모 일정보다 뒤에 둔다.
  if (d.listing && d.listing > today) return 'listing_scheduled';
  if (r.reviewOutcome === 'approved') return 'approved';
  return 'pre_review';
}

/** 최근 3개월 안에 심사 결과(승인·미승인·철회)가 나온 회사. 그 뒤 신고서를 냈거나 상장했어도 든다 */
export function recentResult(r: IpoRecord, today: string): boolean {
  const d = r.dates.reviewResult;
  return !!r.reviewOutcome && !!d && d <= today && d >= addMonths(today, -3);
}

export interface Approval { until: string; state: 'valid' | 'checking' | 'extended' }
/**
 * 심사 승인이 아직 살아 있는지. 효력은 통지일부터 6개월, 거래소가 연장을 승인하면 최대 1년.
 * 6개월이 지났어도 KIND가 '심사 승인'으로 두면 지우지 않는다 (만료되면 '승인효력기간 만료', 상장하면 '상장 승인'으로 바뀐다).
 * 만료 처리가 며칠 늦을 수 있어 처음 14일은 '확인 중', 그 뒤로 '연장'으로 본다
 */
export function approvalOf(r: IpoRecord, today: string): Approval | undefined {
  const d = r.dates.reviewResult, res = r.preReview?.result?.replace(/\s/g, '');
  if (!d || r.reviewOutcome !== 'approved' || res === '승인효력기간만료' || res === '상장승인') return undefined;
  const until = addMonths(d, 6);
  if (today <= until) return { until, state: 'valid' };
  if (res !== '심사승인' || today > addMonths(d, 12)) return undefined;
  return today <= addDays(until, 14) ? { until, state: 'checking' } : { until: addMonths(d, 12), state: 'extended' };
}
