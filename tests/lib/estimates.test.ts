import { describe, it, expect } from 'vitest';
import { estimateRows } from '@/lib/estimates';
import { rec } from '../helpers/record';

describe('비교할 수 없는 추정치는 뺀다', () => {
  const e = (est: number, act: number) => ({ rcept: '', at: '', statement: '별도' as const, used: [2023], ok: true, est: { '2023': { rev: est, op: null, net: null } }, actual: { '2023': { rev: act, op: null, net: null, fs: '별도' as const } } });
  const run = (name: string, est: number, act: number) => estimateRows([rec({ id: 'z', name, dates: { listing: '2022-01-01' } })], { z: e(est, act) }, () => []).length;
  it('leaves out revenue read in the wrong unit or for one business only, and filers reporting in dollars', () => {
    expect([run('뷰노', 37, 13276), run('코오롱티슈진', 10207, 3), run('보통사', 10000, 45000), run('신약사', 74091, 0)]).toEqual([0, 0, 1, 1]);
  });
});
