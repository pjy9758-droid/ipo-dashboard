import { describe, it, expect } from 'vitest';
import { todayKst, toKstDate, daysBetween, normalizeDate , addMonths } from '@/lib/dates';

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

import { addDays } from '../../src/lib/dates';
describe('addDays', () => {
  it('crosses month and year', () => expect(addDays('2025-12-31', 1)).toBe('2026-01-01'));
  it('handles leap day', () => expect(addDays('2024-02-28', 1)).toBe('2024-02-29'));
  it('negative', () => expect(addDays('2026-03-01', -1)).toBe('2026-02-28'));
});

describe('addMonths', () => {
  it('same day of the month', () => expect(addMonths('2026-11-30', 6)).toBe('2027-05-30'));
  it('clamps to the last day of a shorter month', () => expect(addMonths('2026-08-31', 6)).toBe('2027-02-28'));
});

import { openYear } from '@/lib/dates';
describe('openYear: 연도 하나로 여는 화면의 처음 연도', () => {
  it('is last year until the end of March, then this year', () => {
    expect([openYear('2027-01-01'), openYear('2027-03-31'), openYear('2027-04-01'), openYear('2026-12-31')]).toEqual([2026, 2026, 2027, 2026]);
  });
});
