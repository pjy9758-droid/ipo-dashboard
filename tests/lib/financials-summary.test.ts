import { describe, expect, it } from 'vitest';
import { financialSummary } from '@/lib/financials';
import { rec } from '../helpers/record';

const r = (o: object) => rec({ dates: { preReviewFiled: '2024-05-01' }, ...o } as never);
const y = { year: 2023, revenue: 100, operatingIncome: 20, netIncome: -5, equity: 300 }, mid = { year: 2024, interim: true, revenue: 60, netIncome: 3 };
describe('재무 요약', () => {
  it('거래소에 낸 값이 있으면 그것을 쓴다', () => expect(financialSummary(r({ financials: { revenue: 90, pretaxIncome: 7, netIncome: 6, equity: 50 }, statements: [y] }))).toEqual({ when: '2023년', note: '예비심사 청구 때 낸 최근 사업연도 (연도는 추정)', rows: [['매출액', 90], ['세전이익', 7], ['순이익', 6], ['자기자본', 50]] }));
  it('없으면 증권신고서의 최근 사업연도로 채우고 연도와 출처를 적는다', () => expect(financialSummary(r({ financials: { industry: '제조업' }, statements: [mid, y] }))).toEqual({ when: '2023년', note: '증권신고서의 최근 사업연도', rows: [['매출액', 100], ['영업이익', 20], ['순이익', -5], ['자기자본', 300]] }));
  it('사업연도 실적이 없고 분기나 반기뿐이면 한 해 실적이 아님을 밝힌다', () => expect(financialSummary(r({ statements: [mid] }))).toEqual({ when: '2024년', note: '증권신고서의 분기 또는 반기 누적', rows: [['매출액', 60], ['영업이익', undefined], ['순이익', 3], ['자기자본', undefined]] }));
  it('둘 다 없으면 연도와 출처를 적지 않고 미확인으로 둔다', () => { const f = financialSummary(r({})); expect(f.rows.every(([, v]) => v === undefined)).toBe(true); expect([f.when, f.note]).toEqual([undefined, '미확인']); });
});
