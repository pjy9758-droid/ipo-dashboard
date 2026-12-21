import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { estimateExcerpt, toEstimate, parseKeyAccounts, estimateTargets, ESTIMATES_V } from '../../collector/sources/estimates';
import { rec } from '../helpers/record';

const fx = (n: string) => readFileSync(`tests/fixtures/estimates/${n}`, 'utf-8');

describe('estimateExcerpt', () => {
  it('cuts the estimated income statement used for pricing, not the table of contents', () => {
    const ex = estimateExcerpt(fx('istie.txt'))!;
    expect(ex).toContain('추정 손익계산서');
    expect(ex).toContain('2026연도(E)');
    expect(ex).toContain('13,534');            // 2026년 추정 당기순이익
    expect(ex).toContain('공모가 산정 요약표');  // 어느 해 추정치를 썼는지
  });
  it('finds a table whose years are marked (F) instead of (E)', () => {
    expect(estimateExcerpt(fx('lumir-f.txt'))).toContain('26,651');      // 2026년(F) 당기순이익
  });
  it('finds a table that sits before its 추정 손익계산서 title', () => {
    expect(estimateExcerpt(fx('ich-before.txt'))).toContain('47,789');   // 추정 마지막 해 당기순이익
  });
  it('finds an old table with plain years and no (E) mark', () => {
    expect(estimateExcerpt(fx('wanted-noe.txt'))).toContain('58,349');   // 2025연도 당기순이익
  });
  it('gives nothing when pricing used past results only', () => {
    expect(estimateExcerpt(fx('orum.txt'))).toBeUndefined();
  });
});

describe('toEstimate', () => {
  const source = fx('istie.txt');
  const out = {
    statement: '별도', unit: '백만원', usedYears: [2025, 2026],
    years: [{ year: 2025, revenue: 70644, operatingIncome: 10517, netIncome: 7756 }, { year: 2026, revenue: 87628, operatingIncome: 17517, netIncome: 13534 }],
    quote: '당기순이익 -142 1,151 7,756 13,534',
  };
  it('keeps checked figures in 백만원 with the years used for pricing', () => {
    const e = toEstimate(out, source, '20250102000182', '2026-12-21')!;
    expect(e).toMatchObject({ rcept: '20250102000182', statement: '별도', used: [2025, 2026], ok: true });
    expect(e.est['2026']).toEqual({ rev: 87628, op: 17517, net: 13534 });
  });
  it('converts 천원 and 원 to 백만원', () => {
    const e = toEstimate({ ...out, unit: '천원', years: [{ year: 2025, revenue: 70644000, operatingIncome: null, netIncome: 7756000 }] }, source, 'r', 'd')!;
    expect(e.est['2025']).toEqual({ rev: 70644, op: null, net: 7756 });
  });
  it('marks figures whose quote is not in the filing as unchecked', () => {
    expect(toEstimate({ ...out, quote: '없는 문장' }, source, 'r', 'd')!.ok).toBe(false);
  });
  it('gives nothing when no estimated year came back', () => {
    expect(toEstimate({ ...out, years: [] }, source, 'r', 'd')).toBeUndefined();
  });
});

describe('parseKeyAccounts (DART 단일회사 주요계정)', () => {
  it('reads revenue, operating income and net income in 백만원, separate or consolidated', () => {
    const j = JSON.parse(fx('fnltt-istie-2025.json'));
    expect(parseKeyAccounts(j, '별도')).toEqual({ rev: 32135, op: -5843, net: -4530, fs: '별도' });
    expect(parseKeyAccounts(j, '연결')).toEqual({ rev: 32221, op: -5841, net: -4529, fs: '연결' });
  });
  it('falls back to the other statement when the asked one is missing, and to nothing when there is no data', () => {
    const j = JSON.parse(fx('fnltt-istie-2025.json'));
    j.list = j.list.filter((x: { fs_div: string }) => x.fs_div === 'OFS');
    expect(parseKeyAccounts(j, '연결')!.fs).toBe('별도');
    expect(parseKeyAccounts({ status: '013', message: '조회된 데이타가 없습니다.' }, '별도')).toBeUndefined();
  });
});

describe('estimateTargets', () => {
  const rs = [
    rec({ id: 'a', corpCode: 'c1', dates: { listing: '2025-02-12' }, offer: { valuation: { model: 'PER', basis: '추정치' } } }),
    rec({ id: 'b', corpCode: 'c2', dates: { listing: '2024-05-01' }, offer: { valuation: { model: 'PER', basis: '실적치' } } }),
    rec({ id: 'c', corpCode: 'c3', dates: { listing: '2023-05-01' } }),
    rec({ id: 'd', corpCode: 'c4', dates: { listing: '2026-11-01' } }),
  ];
  it('picks listings old enough to have actuals, skips past-results pricing and done ones, newest first', () => {
    const t = estimateTargets(rs, { v: ESTIMATES_V, byId: {} }, c => `r-${c}`, '2026-12-21', 10);
    expect(t.map(x => x.r.id)).toEqual(['a', 'c']);   // b는 실적치, d는 아직 실적 연도가 안 지남
    expect(estimateTargets(rs, { v: ESTIMATES_V, byId: { a: { none: true } } }, c => `r-${c}`, '2026-12-21', 10).map(x => x.r.id)).toEqual(['c']);
  });
  it('reads a company again when it is in the retry list and was marked 추정 없음', () => {
    const prev = { v: ESTIMATES_V, byId: { a: { none: true as const }, c: { none: true as const } } };
    expect(estimateTargets(rs, prev, c => `r-${c}`, '2026-12-21', 10, new Set(['a'])).map(x => x.r.id)).toEqual(['a']);
  });
});
