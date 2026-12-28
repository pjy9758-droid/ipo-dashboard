import { describe, it, expect } from 'vitest';
import { brokerSheets, leagueSheets } from '@/lib/work-sheets';
import { brokerTable, brokerHistory } from '@/lib/brokers';
import { leagueTable } from '@/lib/league';
import { rec } from '../helpers/record';

const T = '2026-12-28', E = 1e8;
const pr = (id: string, filed: string) => rec({ id, name: id, preReview: { sponsors: ['삼성증권(주)'], result: '심사승인' }, dates: { preReviewFiled: filed } });
const deal = (id: string, listing: string) => rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000, syndicate: [{ name: '삼성증권', role: '대표', amount: 100 * E }] } });
describe('엑셀의 회사 목록도 1월부터 (사용자 요청, 2026-12-28)', () => {
  it('심사 청구 순위: 청구 회사와, 펼친 증권사의 여러 해 회사가 오래된 날부터', () => {
    const rs = [pr('가', '2026-03-02'), pr('나', '2026-11-02'), pr('다', '2025-02-01'), pr('라', '2025-08-01')], h = brokerHistory(rs, '삼성', 2016, 2026, ['general']);
    const s = brokerSheets({ names: ['삼성'], years: [2025, 2026].map(year => ({ year, rows: brokerTable(rs, year, ['general']).rows })), history: { broker: '삼성', ...h } }), names = (n: string, i: number) => s.find(x => x.name === n)!.rows.map(r => r[i]);
    expect(names('청구 회사', 1)).toEqual(['다', '라', '가', '나']); expect(names('삼성 회사', 0)).toEqual(['다', '라', '가', '나']);
    expect(h.years[0].companies.map(c => c.name)).toEqual(['나', '가']);   // 화면이 쓰는 원래 목록은 건드리지 않는다
  });
  it('리그테이블: 참여한 상장. 전체 연도도 같다', () => {
    const rs = [deal('가', '2026-03-02'), deal('나', '2026-11-02'), deal('다', '2025-02-01')], of = (y: number | null) => leagueSheets(leagueTable(rs, y, 'amount', T, ['general']).rows)[1].rows.map(r => r[1]);
    expect(of(2026)).toEqual(['가', '나']); expect(of(null)).toEqual(['다', '가', '나']);
  });
});
