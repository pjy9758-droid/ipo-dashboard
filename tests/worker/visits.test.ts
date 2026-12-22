import { describe, it, expect } from 'vitest';
import type { DatabaseSync as Db } from 'node:sqlite';
import { VisitCounter } from '../../worker/src/visits';

/** 진짜 SQLite로 돌려 본다 (Durable Object 저장소와 같은 문법) */
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as { DatabaseSync: typeof Db };
const make = (now: () => Date) => { const db = new DatabaseSync(':memory:');
  return new VisitCounter({ storage: { sql: { exec: (q, ...a) => { const rows = db.prepare(q).all(...(a as string[])); return { toArray: () => rows.map(r => ({ ...r })) }; } } } }, undefined, now); };
const hit = (o: VisitCounter, b: unknown) => o.fetch(new Request('https://x/visit', { method: 'POST', body: JSON.stringify(b) }));
const all = async (o: VisitCounter) => (await o.fetch(new Request('https://x/visits'))).json();

describe('방문 계수기', () => {
  it('counts views, first visits, pages and devices one by one, by Korean date', async () => {
    let now = new Date('2026-12-22T14:00:00Z'); const o = make(() => now);
    await hit(o, { first: true, path: '/', device: 'desktop' }); await hit(o, { first: false, path: '/stats/', device: 'desktop' }); await hit(o, { first: true, path: '/', device: 'mobile' });
    now = new Date('2026-12-22T15:30:00Z'); await hit(o, { first: true, path: '/', device: 'mobile' });   // 한국 다음 날
    expect(await all(o)).toEqual({
      daily: [{ date: '2026-12-22', views: 3, visits: 2 }, { date: '2026-12-23', views: 1, visits: 1 }],
      pages: [{ date: '2026-12-22', name: '/', views: 2 }, { date: '2026-12-22', name: '/stats/', views: 1 }, { date: '2026-12-23', name: '/', views: 1 }],
      devices: [{ date: '2026-12-22', name: 'desktop', views: 2 }, { date: '2026-12-22', name: 'mobile', views: 1 }, { date: '2026-12-23', name: 'mobile', views: 1 }] });
  });
  it('an odd path or device is not stored, only the view is counted', async () => {
    const o = make(() => new Date('2026-12-22T01:00:00Z'));
    await hit(o, { path: '<script>', device: 'x' }); await hit(o, null);
    expect(await all(o)).toEqual({ daily: [{ date: '2026-12-22', views: 2, visits: 0 }], pages: [], devices: [] });
  });
});

describe('바닥글 숫자', () => {
  it('gives only today and the total visits, by Korean date', async () => {
    let now = new Date('2026-12-22T01:00:00Z'); const o = make(() => now);
    await hit(o, { first: true }); await hit(o, { first: true }); now = new Date('2026-12-23T01:00:00Z'); await hit(o, { first: true }); await hit(o, { first: false });
    expect(await (await o.fetch(new Request('https://x/count'))).json()).toEqual({ today: 1, total: 3 });
  });
});
