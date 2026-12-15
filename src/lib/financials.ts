import type { IpoRecord } from './types';

export interface LatestFinancials { revenue?: number; netIncome?: number; source: 'KIND' | 'DART'; year?: number;
  /** KIND는 연도를 주지 않아 청구한 해의 전년도로 추정 */
  estimated?: boolean }

/**
 * 목록에 보여 줄 최근 실적 (백만원). KIND 예비심사 청구 때 제출분이 있으면 그것,
 * 없으면 DART 투자설명서 요약재무정보의 최근 사업연도 (분기·반기 열은 건너뜀)
 */
export function latestFinancials(r: IpoRecord): LatestFinancials | undefined {
  const k = r.financials;
  if (k && (k.revenue != null || k.netIncome != null)) {
    const fy = r.dates.preReviewFiled ? Number(r.dates.preReviewFiled.slice(0, 4)) - 1 : undefined;
    return { revenue: k.revenue, netIncome: k.netIncome, source: 'KIND', ...(fy ? { year: fy, estimated: true } : {}) };
  }
  const y = r.statements?.find(s => !s.interim && (s.revenue != null || s.netIncome != null));
  return y ? { revenue: y.revenue, netIncome: y.netIncome, source: 'DART', year: y.year } : undefined;
}
