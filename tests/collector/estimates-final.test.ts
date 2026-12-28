import { describe, it, expect } from 'vitest';
import { sameFigures, reread, finalTargets, type EstimateEntry } from '../../collector/sources/estimates';
import type { IpoRecord } from '../../src/lib/types';

const entry = (x: Partial<EstimateEntry> = {}): EstimateEntry => ({ rcept: '20250101000001', at: '2026-01-01', statement: '별도', used: [2026],
  est: { '2025': { rev: 100, op: 10, net: 8 }, '2026': { rev: 200, op: 20, net: 16 } }, ok: true, actual: { '2025': { rev: 90, op: 5, net: 4, fs: '별도' } }, ...x });

describe('추정 실적을 최종 신고서로 다시 읽기', () => {
  it('숫자가 모두 같으면 AI가 읽지 않는다. 글만 다른 것은 같은 것이다', () => {
    expect(sameFigures('추정 매출 1,234 순이익 5,678', '추정 매출은 1,234, 순이익은 5,678 정정')).toBe(true);
    expect(sameFigures('추정 매출 1,234 순이익 5,678', '추정 매출 1,200 순이익 5,678')).toBe(false);
    expect(sameFigures('추정 매출 1,234', undefined)).toBe(false);
    expect(sameFigures('숫자 없음', '숫자 없음')).toBe(false);
  });
  it('다시 읽은 값이 확인되지 않으면 옛 값을 지킨다', () => {
    expect(reread(entry(), undefined)).toBeUndefined();
    expect(reread(entry(), entry({ ok: false }))).toBeUndefined();
  });
  it('실제 실적은 같은 재무제표일 때만 이어 쓴다', () => {
    const next = entry({ rcept: '20250301000009', est: { '2025': { rev: 80, op: 8, net: 6 }, '2026': { rev: 200, op: 20, net: 16 } }, actual: {} });
    expect(reread(entry(), next)!.actual).toEqual(entry().actual);
    expect(reread(entry(), next)!.est['2025'].rev).toBe(80);
    expect(reread(entry(), { ...next, statement: '연결' })!.actual).toEqual({});
  });
  it('마지막 문서로 읽지 않은 회사만 고른다', () => {
    const records = [{ id: 'a', corpCode: '1' }, { id: 'b', corpCode: '2' }, { id: 'c', corpCode: '3' }] as unknown as IpoRecord[];
    const byId = { a: entry(), b: entry({ rcept: 'last' }), c: { none: true as const } };
    expect(finalTargets(records, byId, () => 'last').map(x => [x.r.id, x.rcept])).toEqual([['a', 'last']]);
  });
});
describe('다시 읽어 값이 줄면 옛 값을 지킨다', () => {
  const o = entry({ est: { '2025': { rev: 100, op: 10, net: 8 }, '2026': { rev: 200, op: 20, net: 16 }, '2027': { rev: 300, op: 30, net: 24 } } });
  const got = (est: EstimateEntry['est']) => reread(o, entry({ rcept: 'x', est }));
  it('매출이나 이익이 빈칸이 되거나 뒤 연도가 사라지면 받지 않는다', () => {
    expect(got({ '2027': { rev: null, op: null, net: 24 } } as EstimateEntry['est'])).toBeUndefined();
    expect(got({ '2025': { rev: 100, op: 10, net: 8 } })).toBeUndefined();
  });
  it('첫해가 실적이 되어 빠지고 뒤 연도가 정정됐으면 받는다. 뒤 연도가 그대로면 옛 값이 더 온전하다', () => {
    expect(got({ '2026': { rev: 190, op: 18, net: 14 }, '2027': { rev: 300, op: 30, net: 24 } })!.est['2026'].rev).toBe(190);
    expect(got({ '2026': { rev: 200, op: 20, net: 16 }, '2027': { rev: 300, op: 30, net: 24 } })).toBeUndefined();
  });
});
