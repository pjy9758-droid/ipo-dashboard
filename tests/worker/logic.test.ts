import { describe, it, expect } from 'vitest';
import { takeQuota, addCost, searchDeals, companyDetail, kstStamp, DEFAULT_LIMITS, type Kv } from '../../worker/src/logic';
import type { ChatCompany } from '@/lib/chat-data';

function memKv(): Kv & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); } };
}
const now = new Date('2026-12-21T05:00:00Z');   // KST 14:00

describe('quota', () => {
  it('counts per visitor per day and stops at the limit', async () => {
    const kv = memKv();
    const lim = { perIp: 2, perDay: 10, monthCapUsd: 20 };
    expect(await takeQuota(kv, '1.1.1.1', now, lim)).toEqual({ ok: true, left: 1 });
    expect(await takeQuota(kv, '1.1.1.1', now, lim)).toEqual({ ok: true, left: 0 });
    const third = await takeQuota(kv, '1.1.1.1', now, lim);
    expect(third.ok).toBe(false);
    expect((await takeQuota(kv, '2.2.2.2', now, lim)).ok).toBe(true);   // 다른 사람은 됨
  });
  it('stops everyone when the day total is reached', async () => {
    const kv = memKv();
    for (let i = 0; i < 3; i++) await takeQuota(kv, `ip${i}`, now, { perIp: 5, perDay: 3, monthCapUsd: 20 });
    expect((await takeQuota(kv, 'ip9', now, { perIp: 5, perDay: 3, monthCapUsd: 20 })).ok).toBe(false);
  });
  it('stops for the month once the cost cap is spent', async () => {
    const kv = memKv();
    await addCost(kv, now, 19.95);
    expect((await takeQuota(kv, 'a', now)).ok).toBe(true);
    await addCost(kv, now, 0.1);
    const r = await takeQuota(kv, 'b', now);
    expect(r).toMatchObject({ ok: false });
    expect(kv.m.get('cost:2026-12')).toBe('20050000');
  });
  it('uses Korean dates', () => {
    expect(kstStamp(new Date('2026-12-31T16:00:00Z'))).toEqual({ day: '2027-01-01', month: '2027-01' });
  });
});

const data: ChatCompany[] = [
  { id: 'a', n: '가로봇', m: 'KOSDAQ', ty: 'general', dt: { listing: '2025-03-01' }, lead: ['KB'], th: ['로봇'], biz: '협동로봇 제조', risk: { b: ['경쟁 위험'], c: [] } },
  { id: 'b', n: '나바이오', m: 'KOSDAQ', ty: 'general', dt: { listing: '2026-05-01' }, lead: ['한투'], th: ['ADC·항체'] },
  { id: 'c', n: '다로봇', m: 'KOSPI', ty: 'general', dt: { listing: '2023-01-01' }, lead: ['미래'], th: ['로봇'] },
];

describe('search and detail', () => {
  it('filters by theme, years, market and broker, newest first, without long fields', () => {
    const r = searchDeals(data, { theme: '로봇' });
    expect(r.deals.map(d => d.id)).toEqual(['a', 'c']);
    expect('risk' in r.deals[0]).toBe(false);
    expect(searchDeals(data, { theme: '로봇', from_year: 2024 }).deals.map(d => d.id)).toEqual(['a']);
    expect(searchDeals(data, { market: '코스피' }).deals.map(d => d.id)).toEqual(['c']);
    expect(searchDeals(data, { broker: '한투' }).deals.map(d => d.id)).toEqual(['b']);
    expect(searchDeals(data, { query: '협동' }).deals.map(d => d.id)).toEqual(['a']);
  });
  it('finds one company by id, exact name or part of the name', () => {
    expect((companyDetail(data, '가로봇') as ChatCompany).risk?.b).toEqual(['경쟁 위험']);
    expect((companyDetail(data, '바이오') as ChatCompany).id).toBe('b');
    expect(companyDetail(data, '없는회사')).toHaveProperty('error');
  });
});

describe('default daily limit', () => {
  it('lets one person ask 3 questions a day', () => {
    expect(DEFAULT_LIMITS.perIp).toBe(3);
  });
});
