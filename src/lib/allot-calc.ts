/** 일반 청약 배정 예상 (2021년부터: 일반 물량의 절반 이상 균등, 나머지 비례). 증권사마다 세부 방식이 달라 예상치일 뿐이다 */
export interface AllotInput { price: number; retailShares: number; competition: number; accounts?: number; deposit: number; depositRate?: number; equalShare?: number; minShares?: number }
/** equal, proRata의 null은 계산에 쓸 값(청약 건수·일반 배정 주수, 경쟁률)이 없다는 뜻. full은 미달이라 청약한 만큼 모두 배정 */
export interface AllotEstimate { applied: number; equal: number | null; proRata: number | null; total: number; belowMin: boolean; full?: boolean }

export function estimateAllotment(x: AllotInput): AllotEstimate {
  const rate = x.depositRate ?? 0.5, eq = x.equalShare ?? 0.5, min = x.minShares ?? 10;
  const raw = Math.floor(x.deposit / (x.price * rate) + 1e-9);
  if (raw < min) return { applied: raw, equal: 0, proRata: 0, total: 0, belowMin: true };
  const applied = Math.floor(raw / 10) * 10;   // 청약 단위는 적어도 10주
  if (x.competition > 0 && x.competition <= 1) return { applied, equal: null, proRata: null, total: applied, belowMin: false, full: true };
  // 경쟁률 = 전체 청약 주수 / 일반 배정 주수 → 비례 몫 = 내 청약 주수 × 비례 비중 / 경쟁률
  const proRata = x.competition > 0 ? (applied * (1 - eq)) / x.competition : null;
  const equal = x.accounts && x.retailShares > 0 ? Math.min(applied, (x.retailShares * eq) / x.accounts) : null;
  return { applied, equal, proRata, total: Math.min(applied, (equal ?? 0) + (proRata ?? 0)), belowMin: false };
}

/** 청약 건수를 모를 때 쓰는 값: 2024년 1월~2026년 12월 상장한 211곳의 발행실적보고서에서 경쟁률 구간별 청약 건수의 중간값 */
export const usualAccounts = (competition: number): number => ([[50, 20_000], [300, 60_000], [1500, 230_000], [2500, 330_000]] as const).find(([to]) => competition < to)?.[1] ?? 410_000;

/** 경쟁률과 청약 건수가 서로 맞지 않는 값인지: 한 건당 평균 증거금이 1억원을 넘거나(few, 원), 평균 청약이 최소 10주보다 적으면(many, 주) 알린다 */
export function oddAccounts(x: AllotInput): { few: number } | { many: number } | null {
  if (!x.accounts || !(x.competition > 1) || !(x.retailShares > 0)) return null;
  const each = (x.competition * x.retailShares) / x.accounts, won = each * x.price * (x.depositRate ?? 0.5);
  return won > 100_000_000 ? { few: won } : each < 10 ? { many: each } : null;
}
