import { describe, it, expect } from 'vitest';
import { todayKst, toKstDate, daysBetween, normalizeDate } from '@/lib/dates';

describe('todayKst', () => {
  it('rolls over to the next day after 15:00 UTC', () => {
    expect(todayKst(new Date('2026-12-14T22:30:00Z'))).toBe('2026-12-15');
  });
  it('stays on the same day before 15:00 UTC', () => {
    expect(todayKst(new Date('2026-12-14T14:59:00Z'))).toBe('2026-12-14');
  });
});

describe('toKstDate', () => {
  it('converts an ISO timestamp to a KST date', () => {
    expect(toKstDate('2026-12-31T16:00:00Z')).toBe('2027-01-01');
  });
});

describe('normalizeDate', () => {
  it.each([
    ['2026.12.14', '2026-12-14'],
    ['20261214', '2026-12-14'],
    ['2026-12-14', '2026-12-14'],
    ['2026/12/14', '2026-12-14'],
    [' 2026. 1. 5 ', '2026-01-05'],
  ])('%s -> %s', (raw, want) => expect(normalizeDate(raw)).toBe(want));
  it('throws on unparseable input', () => {
    expect(() => normalizeDate('미정')).toThrow();
  });
});

describe('daysBetween', () => {
  it('counts calendar days', () => {
    expect(daysBetween('2026-01-01', '2026-03-01')).toBe(59);
  });
});
