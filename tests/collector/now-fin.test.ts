import { describe, it, expect } from 'vitest';
import { parseAccounts, parseShares, expectedYear, nowMultiples } from '../../collector/sources/now-fin';

const row = (sj: string, id: string, nm: string, v: string) => ({ sj_div: sj, account_id: id, account_nm: nm, thstrm_amount: v });
const list = [
  row('BS', 'ifrs-full_CashAndCashEquivalents', '현금및현금성자산', '10,000,000,000'),
  row('BS', 'ifrs-full_ShorttermBorrowings', '단기차입금', '3,000,000,000'),
  row('BS', 'ifrs-full_LongtermBorrowings', '장기차입금', '2,000,000,000'),
  row('BS', 'ifrs-full_CurrentPortionOfLongtermBorrowings', '유동성장기부채', '1,000,000,000'),
  row('CIS', 'ifrs-full_Revenue', '매출액', '120,000,000,000'),
  row('CIS', 'dart_OperatingIncomeLoss', '영업이익(손실)', '9,000,000,000'),
  row('CIS', 'ifrs-full_ProfitLoss', '당기순이익(손실)', '7,000,000,000'),
  row('CIS', 'ifrs-full_ProfitLossAttributableToOwnersOfParent', '지배기업의 소유주에게 귀속되는 당기순이익(손실)', '6,000,000,000'),
  row('CF', 'ifrs-full_AdjustmentsForDepreciationExpense', '감가상각비', '2,500,000,000'),
  row('CF', '-표준계정코드 미사용-', '무형자산상각비', '500,000,000'),
];

describe('DART 재무제표 읽기', () => {
  it('reads revenue, owners net income, operating income, depreciation and net debt (won → 백만원)', () => {
    expect(parseAccounts(list)).toEqual({ revenue: 120000, netIncome: 6000, operatingIncome: 9000, da: 3000, netDebt: -4000 });
  });
  it('leaves depreciation out when the cash flow statement does not show it', () => {
    expect(parseAccounts(list.filter(x => x.sj_div !== 'CF')).da).toBeUndefined();
  });
  it('reads issued common shares', () => {
    expect(parseShares([{ se: '보통주', istc_totqy: '12,345,678' }, { se: '우선주', istc_totqy: '100' }, { se: '합계', istc_totqy: '12,345,778' }])).toBe(12345678);
  });
  it('expects last year after March (사업보고서 마감), else the year before', () => {
    expect(expectedYear('2026-12-22')).toBe(2025);
    expect(expectedYear('2026-03-15')).toBe(2024);
    expect(expectedYear('2026-04-02')).toBe(2025);
  });
});

describe('현재가 기준 배수', () => {
  const f = { year: 2025, revenue: 120000, netIncome: 6000, operatingIncome: 9000, da: 3000, netDebt: -4000, shares: 10_000_000 };
  it('computes market cap, PSR, PER and EV/EBITDA from the latest price', () => {
    const m = nowMultiples(f, 20000);   // 시가총액 2,000억
    expect(m.cap).toBe(200000);
    expect(m.psr).toBeCloseTo(1.667, 2);
    expect(m.per).toBeCloseTo(33.33, 1);
    expect(m.evEbitda).toBeCloseTo((200000 - 4000) / 12000, 2);
  });
  it('gives a reason instead of a number when it cannot be computed', () => {
    const m = nowMultiples({ ...f, netIncome: -100, da: undefined }, 20000);
    expect(m.per).toBeUndefined(); expect(m.why.per).toBe('적자');
    expect(m.evEbitda).toBeUndefined(); expect(m.why.evEbitda).toBe('감가상각비 미확인');
  });
});
