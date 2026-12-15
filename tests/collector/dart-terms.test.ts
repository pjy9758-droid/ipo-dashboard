import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseOfferingTerms, parseSummaryFinancials } from '../../collector/sources/dart-terms';

const doc = readFileSync('tests/fixtures/dart/prospectus-mds-20261211000519.xml', 'utf-8');

describe('parseOfferingTerms', () => {
  const t = parseOfferingTerms(doc);
  it('group allotment uses the last (corrected) statement', () => expect(t.allotment).toEqual({
    institution: { pct: [75, 75], shares: [1687500, 1687500] },
    retail: { pct: [25, 25], shares: [562500, 562500] },
  }));
  it('a range before the demand forecast is kept as a range', () =>
    expect(parseOfferingTerms('<P>일반청약자 : 총 공모주식의 25% ~ 30%(562,500주 ~ 675,000주)를 배정합니다.</P>').allotment)
      .toEqual({ retail: { pct: [25, 30], shares: [562500, 675000] } }));
  it('employee stock ownership allotment', () =>
    expect(parseOfferingTerms('<P>③ 우리사주조합 : 총 공모주식의 4.5%(391,500주)를 배정합니다.</P>').allotment)
      .toEqual({ employee: { pct: [4.5, 4.5], shares: [391500, 391500] } }));
  it('deposit rates and refund date', () => {
    expect(t.depositRate).toEqual({ institution: 0, retail: 50 });
    expect(t.refundDate).toBe('2026-12-17');
  });
  it('nothing found → empty', () => expect(parseOfferingTerms('<P>없음</P>')).toEqual({}));
});

describe('parseSummaryFinancials', () => {
  const f = parseSummaryFinancials(doc)!;
  it('annual columns only, latest first, in 백만원', () => {
    expect(f.map(p => p.year)).toEqual([2025, 2024, 2023]);
    expect(f[0]).toEqual({ year: 2025, revenue: 97972, operatingIncome: 7574, netIncome: 6512, assets: 87468,
      currentAssets: 27605, currentLiabilities: 18138, liabilities: 33650, capital: 1095, equity: 53818 });
  });
  it('the latest interim column is kept separately for share counts', () =>
    expect(parseSummaryFinancials(doc, { interim: true })![0]).toMatchObject({ year: 2026, interim: true, capital: 2595 }));
  it('천원 unit is converted', () => {
    const html = `<P>(단위: 천원)</P><TABLE><TR><TD>구 분</TD><TD>2025년(제3기)</TD></TR><TR><TD>회계처리기준</TD><TD>K-IFRS</TD></TR>
      <TR><TD>자산총계</TD><TD>5,000,000</TD></TR><TR><TD>매출액</TD><TD>(1,234,567)</TD></TR></TABLE>`;
    expect(parseSummaryFinancials(html)).toEqual([{ year: 2025, assets: 5000, revenue: -1235 }]);
  });
  it('no table → undefined', () => expect(parseSummaryFinancials('<P>없음</P>')).toBeUndefined());
});
