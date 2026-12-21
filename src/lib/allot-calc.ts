/** 일반 청약 배정 예상 (2021년부터: 일반 물량의 절반 이상 균등, 나머지 비례). 증권사마다 세부 방식이 달라 예상치일 뿐이다 */
export interface AllotInput { price: number; retailShares: number; competition: number; accounts?: number; deposit: number; depositRate?: number; equalShare?: number; minShares?: number }
export interface AllotEstimate { applied: number; equal: number | null; proRata: number; total: number; belowMin: boolean }

export function estimateAllotment(x: AllotInput): AllotEstimate {
  const rate = x.depositRate ?? 0.5, eq = x.equalShare ?? 0.5, min = x.minShares ?? 10;
  const applied = Math.floor(x.deposit / (x.price * rate));
  if (applied < min) return { applied, equal: 0, proRata: 0, total: 0, belowMin: true };
  // 경쟁률 = 전체 청약 주수 / 일반 배정 주수 → 비례 몫 = 내 청약 주수 × 비례 비중 / 경쟁률
  const proRata = x.competition > 0 ? (applied * (1 - eq)) / x.competition : 0;
  const equal = x.accounts && x.accounts > 0 ? (x.retailShares * eq) / x.accounts : null;
  return { applied, equal, proRata, total: (equal ?? 0) + proRata, belowMin: false };
}
