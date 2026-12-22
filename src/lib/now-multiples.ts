/** 최근 사업보고서 실적(백만원)과 발행주식수로 현재가 기준 배수를 계산한다. 계산 못 하면 까닭을 적는다 */
export interface NowFin { year: number; revenue?: number; netIncome?: number; operatingIncome?: number; da?: number; netDebt?: number; shares?: number }
export interface NowMultiples { cap?: number; psr?: number; per?: number; evEbitda?: number; why: { psr?: string; per?: string; evEbitda?: string } }

export function nowMultiples(f: NowFin, price?: number): NowMultiples {
  const why: NowMultiples['why'] = {};
  if (!price || !f.shares) { const w = !price ? '현재가 없음' : '주식수 미확인'; return { why: { psr: w, per: w, evEbitda: w } }; }
  const cap = (price * f.shares) / 1e6;
  const out: NowMultiples = { cap, why };
  if (f.revenue == null) why.psr = '매출 미확인'; else if (f.revenue <= 0) why.psr = '매출 없음'; else out.psr = cap / f.revenue;
  if (f.netIncome == null) why.per = '순이익 미확인'; else if (f.netIncome <= 0) why.per = '적자'; else out.per = cap / f.netIncome;
  if (f.operatingIncome == null) why.evEbitda = '영업이익 미확인';
  else if (f.da == null) why.evEbitda = '감가상각비 미확인';
  else if (f.netDebt == null) why.evEbitda = '순차입금 미확인';
  else if (f.operatingIncome + f.da <= 0) why.evEbitda = 'EBITDA 적자';
  else out.evEbitda = (cap + f.netDebt) / (f.operatingIncome + f.da);
  return out;
}
