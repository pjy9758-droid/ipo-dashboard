import { describe, it, expect } from 'vitest';
import { detectScheduleChanges, mergeScheduleChanges, recentChanges, type ScheduleChange } from '@/lib/schedule-changes';
import { rec } from '../helpers/record';

const T = '2026-12-21';

describe('detectScheduleChanges', () => {
  it('records a moved date for a company whose schedule is near (and only real changes)', () => {
    const prev = [
      rec({ id: 'a', name: '가', dates: { subscriptionStart: '2026-12-22', subscriptionEnd: '2026-12-23', listing: '2026-12-30' } }),
      rec({ id: 'b', name: '나', dates: { listing: '2026-12-24' } }),
      rec({ id: 'c', name: '다', dates: { listing: '2025-03-01' } }),
    ];
    const next = [
      rec({ id: 'a', name: '가', dates: { subscriptionStart: '2026-12-29', subscriptionEnd: '2026-12-30', listing: '2027-01-07' } }),
      rec({ id: 'b', name: '나', dates: { listing: '2026-12-24' } }),           // 그대로
      rec({ id: 'c', name: '다', dates: { listing: '2025-03-02' } }),           // 지난 일 (상장 오래전): 무시
    ];
    const ch = detectScheduleChanges(prev, next, '2026-12-21T10:00:00Z', T);
    expect(ch.map(c => [c.id, c.field, c.from, c.to])).toEqual([
      ['a', 'subscriptionStart', '2026-12-22', '2026-12-29'],
      ['a', 'subscriptionEnd', '2026-12-23', '2026-12-30'],
      ['a', 'listing', '2026-12-30', '2027-01-07'],
    ]);
    expect(ch[0].name).toBe('가');
    expect(ch[0].at).toBe('2026-12-21T10:00:00Z');
  });
  it('ignores a date that only appears or disappears (new filing, or listing cleared after a postponement)', () => {
    const prev = [rec({ id: 'a', dates: { subscriptionStart: '2026-12-22' } })];
    const next = [rec({ id: 'a', dates: { subscriptionStart: '2026-12-22', listing: '2026-12-30' } })];
    expect(detectScheduleChanges(prev, next, 'x', T)).toEqual([]);
  });
});

describe('mergeScheduleChanges / recentChanges', () => {
  const c = (id: string, at: string): ScheduleChange => ({ id, name: id, field: 'listing', from: '2026-12-01', to: '2026-12-02', at });
  it('keeps the last 30 days only', () => {
    const merged = mergeScheduleChanges([c('old', '2026-11-01T00:00:00Z'), c('mid', '2026-12-01T00:00:00Z')], [c('new', '2026-12-21T00:00:00Z')], T);
    expect(merged.map(x => x.id)).toEqual(['new', 'mid']);
  });
  it('recentChanges groups changes of the last 7 days by company', () => {
    const m = recentChanges([c('a', '2026-12-20T00:00:00Z'), c('a', '2026-12-19T00:00:00Z'), c('b', '2026-12-10T00:00:00Z')], T);
    expect(Object.keys(m)).toEqual(['a']);
    expect(m.a).toHaveLength(2);
  });
});
