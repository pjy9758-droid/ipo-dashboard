import { describe, it, expect } from 'vitest';
import { latestFinancials } from '@/lib/financials';
import { rec } from '../helpers/record';

describe('latestFinancials', () => {
  it('uses the KIND pre-review figures when present', () => {
    expect(latestFinancials(rec({ financials: { revenue: 100, netIncome: -5 }, statements: [{ year: 2025, revenue: 900, netIncome: 90 }] })))
      .toEqual({ revenue: 100, netIncome: -5, source: 'KIND' });
  });
  it('falls back to the latest full year of the DART summary financials, skipping interim columns', () => {
    expect(latestFinancials(rec({ statements: [{ year: 2026, interim: true, revenue: 50 }, { year: 2025, revenue: 900, netIncome: 90 }, { year: 2024, revenue: 700 }] })))
      .toEqual({ revenue: 900, netIncome: 90, source: 'DART', year: 2025 });
  });
  it('returns nothing when neither source has figures', () => {
    expect(latestFinancials(rec({}))).toBeUndefined();
  });
});
