import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkHoldings, checkMergers, checkSyndicate } from '../../collector/sources/struct-checks';
import { bulkLoss } from '../../collector/sources/bulk-guard';
import { loadHoldings, loadRecords } from '@/lib/data';
import { rec } from '../helpers/record';

describe('인수단', () => {
  const run = (syndicate: object[], offer = {}) => checkSyndicate([rec({ id: 'a', name: '가', listingType: 'general', dates: { listing: '2026-12-10' }, offer: { finalPrice: 10000, amountKrw: 10_000_000_000, underwriters: ['한투'], syndicate, ...offer } } as never)]);
  const A = { name: '한국투자증권', role: '대표', shares: 700_000, amount: 7_000_000_000 }, B = { name: '신한투자증권', role: '인수', shares: 300_000, amount: 3_000_000_000 };
  it('합계, 공모가, 대표주관사가 모두 맞으면 아무 말이 없다', () => expect(run([A, B])).toEqual([]));
  it('합계가 공모금액과 다르거나, 몫이 공모가와 안 맞거나, 거래소의 주관사가 빠졌으면 인수단을 비운다', () => {
    expect(run([A])[0]).toMatchObject({ hide: 'syndicate', what: '인수단 금액의 합 70.0억, 공모금액 100.0억' });
    expect(run([{ ...A, shares: 70_000 }, B])[0]).toMatchObject({ hide: 'syndicate', what: expect.stringContaining('한국투자증권의 인수금액이 주식 수 곱하기 공모가와 다름') });
    expect(run([A, B], { underwriters: ['삼성'] })[0]).toMatchObject({ hide: 'syndicate', what: expect.stringContaining('거래소의 주관사 삼성') });
  });
});
describe('스팩 합병', () => {
  const M = { co: '나', spac: '다스팩', keep: 'spac', coPrice: 6000, spacPrice: 2000, ratio: 3, board: '2026-01-02', meeting: '2026-05-02', merged: '2026-06-02', listing: '2026-06-20' };
  it('합병비율은 존속회사가 어느 쪽이든 두 가액의 비율과 같아야 한다', () => {
    expect(checkMergers([M, { ...M, keep: 'co', ratio: .3333333 }], '2026-12-01')).toEqual([]); expect(checkMergers([{ ...M, ratio: 3.2 }], '2026-12-01')[0].what).toContain('합병비율 3.2');
  });
  it('날짜의 앞뒤가 바뀌었거나, 총회가 지난 지 넉 달인데 합병일이 없으면 알린다 (액션스퀘어)', () => {
    expect(checkMergers([{ ...M, meeting: '2025-05-02' }], '2026-12-01')[0].what).toContain('날짜의 앞뒤'); expect(checkMergers([{ ...M, merged: undefined, listing: undefined }], '2026-12-01')[0].what).toContain('합병일'); expect(checkMergers([{ ...M, merged: undefined, listing: undefined, outcome: 'withdrawn' }], '2026-12-01')).toEqual([]);
  });
});
it('보유 물량: 회사가 없거나 주식 수가 공모주식보다 많으면 알린다', () => {
  const R = [rec({ id: 'a', name: '가', offer: { shares: 1_000_000, finalPrice: 10000 } } as never)], H = (x: object) => [{ recordId: 'a', company: '가', broker: '한투', kind: 'obligation', shares: 30_000, amountKrw: 300_000_000, pricePerShare: 10000, ...x }] as never;
  expect(checkHoldings(H({}), R)).toEqual([]); expect(checkHoldings(H({ shares: 3_000_000, amountKrw: 30_000_000_000 }), R)[0].what).toContain('공모주식'); expect(checkHoldings(H({ amountKrw: 900_000_000 }), R)[0].what).toContain('취득금액'); expect(checkHoldings(H({ recordId: 'z' }), R)[0].what).toContain('회사를 찾을 수 없음');
});
describe('한꺼번에 많이 사라지면 멈춘다', () => {
  const big = (n: number, f: (i: number) => object) => ({ byId: Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, f(i)])) });
  it('칸이 스무 개 넘게, 5% 넘게 줄면 어느 칸이 얼마나 줄었는지 준다', () => {
    const old = big(400, () => ({ rev: 1, op: 2 }));
    expect(bulkLoss(old, big(400, i => (i < 100 ? { rev: 1 } : { rev: 1, op: 2 })))).toEqual([{ field: 'op', before: 400, after: 300 }]); expect(bulkLoss(old, big(395, () => ({ rev: 1, op: 2 })))).toEqual([]); expect(bulkLoss(old, big(500, () => ({ rev: 1, op: 2 })))).toEqual([]);
  });
  it('목록으로 된 자료도 센다', () => expect(bulkLoss(Array.from({ length: 300 }, () => ({ a: { b: 1 } })), Array.from({ length: 100 }, () => ({ a: { b: 1 } })))).toEqual([{ field: 'a.b', before: 300, after: 100 }]));
});
describe.skipIf(process.env.SKIP_DATA_CHECK)('저장된 자료에 어긋난 곳이 없다', () => {
  const R = loadRecords({ held: false });
  it('인수단', () => expect(checkSyndicate(R)).toEqual([])); it('보유 물량', () => expect(checkHoldings(loadHoldings(), R)).toEqual([]));
  it('스팩 합병', () => expect(checkMergers(JSON.parse(readFileSync('data/spac-mergers.json', 'utf-8')).list, '2026-12-01')).toEqual([]));
});
