import type { IpoRecord } from './types';

export interface LatestFinancials { revenue?: number; netIncome?: number; source: 'KIND' | 'DART'; year?: number;
  /** KIND는 연도를 주지 않아 청구한 해의 전년도로 추정 */
  estimated?: boolean }

/** 거래소에 낸 실적의 사업연도. 신고서의 어느 해 매출이나 순이익과 같으면 그 해, 아니면 청구일로 추정한다 (1, 2월에는 전해 결산이 끝나지 않아 두 해 앞) */
export function kindYear(r: IpoRecord): number | undefined {
  const k = r.financials, p = r.dates.preReviewFiled, near = (a?: number, b?: number) => a != null && b != null && Math.abs(a - b) <= Math.max(2, Math.abs(b) * .01);
  const hit = r.statements?.find(s => !s.interim && (k?.revenue ? near(k.revenue, s.revenue) : near(k?.netIncome, s.netIncome)));
  return hit?.year ?? (p ? Number(p.slice(0, 4)) - (p.slice(5, 7) < '03' ? 2 : 1) : undefined);
}

/**
 * 목록에 보여 줄 최근 실적 (백만원). KIND 예비심사 청구 때 제출분이 있으면 그것,
 * 없으면 DART 투자설명서 요약재무정보의 최근 사업연도 (분기·반기 열은 건너뜀)
 */
export function latestFinancials(r: IpoRecord): LatestFinancials | undefined {
  const k = r.financials;
  if (k && (k.revenue != null || k.netIncome != null)) {
    const fy = kindYear(r);
    return { revenue: k.revenue, netIncome: k.netIncome, source: 'KIND', ...(fy ? { year: fy, estimated: true } : {}) };
  }
  const y = r.statements?.find(s => !s.interim && (s.revenue != null || s.netIncome != null));
  return y ? { revenue: y.revenue, netIncome: y.netIncome, source: 'DART', year: y.year } : undefined;
}

export interface FinancialSummary { when?: string; note: string; rows: [label: string, value: number | undefined][] }
/** 상장 직전 사업연도의 실적 (백만원, data/annual-fin.json). 신고서가 없거나 다 읽지 못한 회사용. src는 읽은 문서 */
export interface AnnualFin { /** 결산 연월 YYYY-MM */ end: string; src: 'report' | 'filing'; revenue?: number; operatingIncome?: number; netIncome?: number; equity?: number }
const KEYS = ['revenue', 'operatingIncome', 'netIncome', 'equity'] as const, count = (x?: Partial<Record<typeof KEYS[number], number>>) => KEYS.filter(k => x?.[k] != null).length;
/** 기업 상세의 재무 요약 (백만원). 거래소에 낸 값이 먼저, 없으면 증권신고서의 최근 사업연도, 거기 빈칸이 있으면 사업보고서, 그것도 없으면 분기·반기 */
export function financialSummary(r: IpoRecord, annual?: AnnualFin): FinancialSummary {
  const k = r.financials, full = r.statements?.find(x => !x.interim), s = full ?? r.statements?.[0], bare = k?.revenue == null && k?.netIncome == null;
  const four = (x: Partial<Record<typeof KEYS[number], number>>): FinancialSummary['rows'] => [['매출액', x.revenue], ['영업이익', x.operatingIncome], ['순이익', x.netIncome], ['자기자본', x.equity]];
  if (bare && annual && count(annual) > count(full)) {
    const [y, m] = annual.end.split('-').map(Number);
    return { when: m === 12 ? `${y}년` : `${y}년 ${m}월 결산`, note: `${annual.src === 'report' ? '사업보고서' : '증권신고서'}의 최근 사업연도`, rows: four(annual) };
  }
  if (s && bare) return { when: `${s.year}년`, note: s.interim ? '증권신고서의 분기 또는 반기 누적' : '증권신고서의 최근 사업연도', rows: four(s) };
  const rows: FinancialSummary['rows'] = [['매출액', k?.revenue], ['세전이익', k?.pretaxIncome], ['순이익', k?.netIncome], ['자기자본', k?.equity]];
  if (rows.every(([, v]) => v == null)) return { note: '미확인', rows };
  const y = kindYear(r);
  return { ...(y ? { when: `${y}년` } : {}), note: '예비심사 청구 때 낸 최근 사업연도 (연도는 추정)', rows };
}
