import { describe, it, expect } from 'vitest';
import { parseAccounts, nowMultiples } from '../../collector/sources/now-fin';
import { classifyListingType } from '../../collector/normalize';

describe('원화가 아닌 실적', () => {
  const row = (currency?: string) => [{ sj_div: 'IS', account_id: 'ifrs-full_Revenue', account_nm: '매출액', thstrm_amount: '152000000', ...(currency ? { currency } : {}) }];
  it('달러로 낸 사업보고서는 통화를 적어 둔다', () => { expect(parseAccounts(row('USD'))).toMatchObject({ revenue: 152, currency: 'USD' }); expect(parseAccounts(row('KRW')).currency).toBeUndefined(); expect(parseAccounts(row()).currency).toBeUndefined(); });
  it('외화 실적을 원화 시가총액과 나누지 않는다 (잉글우드랩)', () => { const m = nowMultiples({ year: 2025, revenue: 152, netIncome: 17, operatingIncome: 26, da: 1, netDebt: -11, shares: 19867866, currency: 'USD' }, 10000); expect([m.psr, m.per, m.evEbitda]).toEqual([undefined, undefined, undefined]); expect(m.why).toEqual({ psr: '외화 실적', per: '외화 실적', evEbitda: '외화 실적' }); });
  it('이름이 SPAC으로 끝나도 스팩이다 (IBKS제14호SPAC)', () => expect(classifyListingType('IBKS제14호SPAC', '신규상장')).toBe('spac'));
});
