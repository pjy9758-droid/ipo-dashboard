import type { IpoRecord, AnnualStatement } from './types';

export interface ValuationYear {
  year: number;
  debtRatio?: number; currentRatio?: number; roe?: number; opMargin?: number; revenueGrowth?: number; opGrowth?: number;
  eps?: number; per?: number; bps?: number; pbr?: number; sps?: number; psr?: number;
}
export interface Valuation { shares?: number; price?: number; years: ValuationYear[] }

const div = (a?: number, b?: number) => (a == null || b == null || b === 0 ? undefined : a / b);
const growth = (cur?: number, prev?: number) => (cur == null || prev == null || prev <= 0 ? undefined : cur / prev - 1);

/** 요약재무정보로 재무비율·주가지표를 계산한다.
 *  주식수 = 최근 자본금(분기 열 포함) ÷ 액면가, 가격 = 확정공모가(없으면 희망공모가 상단).
 *  비율의 자본은 그해 말 자본총계 */
export function valuation(r: IpoRecord): Valuation | undefined {
  const st = r.statements ?? [];
  const annual = st.filter(s => !s.interim);
  if (!annual.length) return undefined;
  const capital = st.find(s => s.capital != null)?.capital;
  const shares = capital != null && r.offer.faceValue ? Math.round(capital * 1e6 / r.offer.faceValue) : undefined;
  const price = r.offer.finalPrice ?? r.offer.priceBandHigh;
  const perShare = (x?: number) => (x == null || !shares ? undefined : x * 1e6 / shares);
  const years = annual.map((s: AnnualStatement, i): ValuationYear => {
    const prev = annual[i + 1];
    const eps = perShare(s.netIncome), bps = perShare(s.equity), sps = perShare(s.revenue);
    return {
      year: s.year,
      debtRatio: div(s.liabilities, s.equity), currentRatio: div(s.currentAssets, s.currentLiabilities),
      roe: div(s.netIncome, s.equity), opMargin: div(s.operatingIncome, s.revenue),
      revenueGrowth: growth(s.revenue, prev?.revenue), opGrowth: growth(s.operatingIncome, prev?.operatingIncome),
      eps, bps, sps, per: div(price, eps), pbr: div(price, bps), psr: div(price, sps),
    };
  });
  return { shares, price, years };
}
