import type { IpoRecord, Stage } from './types';

/** 기록과 오늘 날짜(KST, YYYY-MM-DD)로 현재 단계를 판정한다. 위에서부터 처음 맞는 규칙. */
export function currentStage(r: IpoRecord, today: string): Stage {
  const d = r.dates;
  if (r.reviewOutcome === 'withdrawn' || r.offerWithdrawn) return 'withdrawn';   // 심사 철회 또는 공모 철회(철회신고서)
  if (r.reviewOutcome === 'rejected') return 'rejected';
  if (d.listing && d.listing <= today) return 'listed';
  if (d.subscriptionEnd && d.subscriptionEnd < today) return 'listing_scheduled';
  if (d.subscriptionStart && d.subscriptionStart <= today) return 'subscription';
  if (d.demandForecastStart && d.demandForecastStart <= today) return 'demand_forecast';
  if (d.registrationFiled) return 'filed';
  // 공모 없이 상장일만 있는 경우(이전상장 등). KIND는 신고서 단계부터 상장예정일을 채우므로 공모 일정보다 뒤에 둔다.
  if (d.listing && d.listing > today) return 'listing_scheduled';
  if (r.reviewOutcome === 'approved') return 'approved';
  return 'pre_review';
}
