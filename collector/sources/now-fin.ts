/** DART 단일회사 전체 재무제표(fnlttSinglAcntAll)와 주식총수(stockTotqySttus)에서 현재가 배수 계산용 값을 읽는다 */
export { nowMultiples } from '../../src/lib/now-multiples';
import type { NowFin } from '../../src/lib/now-multiples';

interface Row { sj_div?: string; account_id?: string; account_nm?: string; thstrm_amount?: string; currency?: string }
const won = (s?: string) => { const v = (s ?? '').replace(/,/g, '').trim(); return /^-?\d+$/.test(v) ? Number(v) : undefined; };
const mil = (v?: number) => (v == null ? undefined : Math.round(v / 1e6));

function pick(rows: Row[], sj: string[], ids: string[], names: RegExp): number | undefined {
  const inSj = rows.filter(r => sj.includes(r.sj_div ?? ''));
  for (const id of ids) { const r = inSj.find(x => x.account_id === id); if (r && won(r.thstrm_amount) != null) return won(r.thstrm_amount); }
  const r = inSj.find(x => names.test((x.account_nm ?? '').replace(/\s/g, '')));
  return r ? won(r.thstrm_amount) : undefined;
}
const sumOf = (xs: (number | undefined)[]) => xs.some(x => x != null) ? xs.reduce<number>((a, x) => a + (x ?? 0), 0) : undefined;

/** 매출, 지배주주 순이익(없으면 당기순이익), 영업이익, 감가상각비+무형자산상각비(현금흐름표), 순차입금(차입금+사채-현금). 백만원 */
export function parseAccounts(rows: Row[]): Omit<NowFin, 'year' | 'shares'> {
  const IS = ['IS', 'CIS'];
  const revenue = pick(rows, IS, ['ifrs-full_Revenue'], /^(매출액|영업수익|수익\(매출액\)|매출)$/);
  const netIncome = pick(rows, IS, ['ifrs-full_ProfitLossAttributableToOwnersOfParent'], /^지배기업.*(소유주|지분).*당기순/) ?? pick(rows, IS, ['ifrs-full_ProfitLoss'], /^당기순(이익|손실)/);
  const operatingIncome = pick(rows, IS, ['dart_OperatingIncomeLoss'], /^영업(이익|손실)/);
  const cf = rows.filter(r => r.sj_div === 'CF');
  const dep = cf.find(r => r.account_id === 'ifrs-full_AdjustmentsForDepreciationExpense' || /^감가상각비/.test((r.account_nm ?? '').replace(/\s/g, '')));
  const amo = cf.find(r => r.account_id === 'ifrs-full_AdjustmentsForAmortisationExpense' || /^무형자산상각비/.test((r.account_nm ?? '').replace(/\s/g, '')));
  const da = sumOf([won(dep?.thstrm_amount), won(amo?.thstrm_amount)]);
  const bs = (id: string, re: RegExp) => pick(rows, ['BS'], [id], re);
  const cash = bs('ifrs-full_CashAndCashEquivalents', /^현금및현금성자산$/);
  const debt = sumOf([bs('ifrs-full_ShorttermBorrowings', /^단기차입금$/), bs('ifrs-full_LongtermBorrowings', /^장기차입금$/),
    bs('ifrs-full_CurrentPortionOfLongtermBorrowings', /^유동성장기(부채|차입금)$/), bs('ifrs-full_BondsIssued', /^사채$/)]);
  const out: Omit<NowFin, 'year' | 'shares'> = {};
  if (revenue != null) out.revenue = mil(revenue);
  if (netIncome != null) out.netIncome = mil(netIncome);
  if (operatingIncome != null) out.operatingIncome = mil(operatingIncome);
  if (da != null) out.da = mil(Math.abs(da));
  if (cash != null) out.netDebt = mil((debt ?? 0) - cash);
  const currency = rows.find(r => r.currency && r.currency !== 'KRW')?.currency;
  if (currency) out.currency = currency;
  return out;
}

/** 보통주 발행주식총수 */
export function parseShares(rows: { se?: string; istc_totqy?: string }[]): number | undefined {
  return won(rows.find(r => (r.se ?? '').replace(/\s/g, '') === '보통주')?.istc_totqy);
}

/** 사업보고서는 3월 말까지 나온다: 4월부터는 지난해, 그 전엔 지지난해 실적을 기대한다 */
export function expectedYear(today: string): number {
  const y = Number(today.slice(0, 4));
  return today.slice(5) >= '04-01' ? y - 1 : y - 2;
}
