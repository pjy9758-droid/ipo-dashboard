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
  const A = { end: '2018-12', src: 'report' as const, revenue: 10, operatingIncome: 2, netIncome: 1, equity: 5 };
  it('신고서에 없으면 사업보고서의 값과 출처로 채운다 (시장만 옮긴 카카오)', () => expect(financialSummary(r({}), A)).toEqual({ when: '2018년', note: '사업보고서의 최근 사업연도', rows: [['매출액', 10], ['영업이익', 2], ['순이익', 1], ['자기자본', 5]] }));
  it('신고서 값에 빈칸이 있거나 분기뿐이면 사업보고서, 모두 있으면 신고서', () => {
    expect(financialSummary(r({ statements: [{ year: 2018, revenue: 10, equity: 5 }] }), A).note).toBe('사업보고서의 최근 사업연도');
    expect(financialSummary(r({ statements: [{ year: 2019, interim: true, revenue: 3, operatingIncome: 1, netIncome: 1, equity: 5 }] }), A).note).toBe('사업보고서의 최근 사업연도');
    expect(financialSummary(r({ statements: [{ year: 2018, revenue: 11, operatingIncome: 2, netIncome: 1, equity: 5 }] }), A).rows[0][1]).toBe(11);
    expect(financialSummary(r({ statements: [{ year: 2018, operatingIncome: 2, netIncome: 1, equity: 5 }] }), { end: '2018-12', src: 'report', equity: 5 }).note).toBe('증권신고서의 최근 사업연도');
  });
  it('12월 결산이 아니면 결산한 달을 적고, 신고서에서 읽은 값은 신고서라고 적는다', () => expect(financialSummary(r({}), { ...A, end: '2017-09', src: 'filing' })).toMatchObject({ when: '2017년 9월 결산', note: '증권신고서의 최근 사업연도' }));
});

describe('거래소에 낸 실적의 연도', () => {
  const k = (preReviewFiled: string, statements?: object[]) => financialSummary(rec({ dates: { preReviewFiled }, financials: { revenue: 132034, netIncome: 890 }, statements } as never)).when;
  it('1, 2월에 청구했으면 아직 결산 전이라 두 해 앞의 값이다', () => { expect(k('2025-02-14')).toBe('2023년'); expect(k('2025-05-02')).toBe('2024년'); });
  it('신고서의 어느 해 매출과 같으면 그 해로 적는다 (싸이닉솔루션, 에스투더블유)', () => {
    expect(k('2025-03-11', [{ year: 2024, revenue: 162573, netIncome: 5521 }, { year: 2023, revenue: 132034, netIncome: 890 }])).toBe('2023년');
    expect(k('2025-03-11', [{ year: 2024, revenue: 132034, netIncome: 890 }, { year: 2023, revenue: 99, netIncome: 1 }])).toBe('2024년');
  });
});
