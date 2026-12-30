import { describe, expect, it } from 'vitest';
import { clearLabels, peak, weeklyReleases } from '@/lib/overhang-weeks';
import type { OverhangRow } from '@/lib/overhang';

const r = (date: string, o: Partial<OverhangRow> = {}) => ({ date, dday: 0, id: o.name ?? 'a', name: 'a', market: 'KOSDAQ', kind: 'holder', label: '', shares: 1_000_000, latest: 10_000, ...o }) as OverhangRow;
describe('주마다 풀리는 물량', () => {
  it('오늘이 든 주부터 마지막 주까지 빈 주도 넣고, 기관 확약과 나머지를 나눠 금액으로 더한다', () => {
    const w = weeklyReleases([r('2026-12-30'), r('2027-01-03', { kind: 'institution', shares: 500_000 }), r('2027-01-12', { name: '큰곳', shares: 3_000_000 })], '2026-12-30', 14);
    expect(w.map(x => x.key)).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']);
    expect(w[0]).toMatchObject({ inst: 50e8, rest: 100e8, n: 2 }); expect(w[1]).toMatchObject({ inst: 0, rest: 0, n: 0 }); expect(w[2].top).toBe('큰곳');
  });
  it('신주인수권은 풀리는 주식이 아니고, 수량이나 시세를 모르는 것은 금액에 못 넣는다 (건수에는 든다)', () => {
    expect(weeklyReleases([r('2026-12-30', { kind: 'warrant' }), r('2026-12-30', { shares: undefined }), r('2026-12-30', { latest: undefined })], '2026-12-30', 1)[0]).toMatchObject({ inst: 0, rest: 0, n: 3 });
  });
  it('좁은 화면에서는 옆 숫자와 겹치는 작은 값의 글씨를 뺀다', () => {
    expect([...clearLabels([1382, 2243, 430], 27, 116)]).toEqual([1, 0, 2]);                 // 높이가 다르면 나란히 둔다
    expect([...clearLabels([6635, 1678, 1429, 205], 27, 116)]).toEqual([0, 1, 3]);           // 1,678과 1,429는 높이도 비슷해 겹친다
    expect([...clearLabels([1382, 1400, 1300], 80, 116)].sort()).toEqual([0, 1, 2]);         // 넓으면 모두
  });
  it('회사 이름은 옆 막대들보다 높을 때만 띄운다', () => { expect(peak([1382, 2243, 430], 0, 1)).toBe(false); expect(peak([1382, 2243, 430], 1, 2)).toBe(true); expect(peak([10, 5, 11], 0, 1)).toBe(true); expect(peak([10, 5, 11], 0, 2)).toBe(false); });
});
