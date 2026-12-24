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
      devices: [{ date: '2026-12-22', name: 'desktop', views: 2 }, { date: '2026-12-22', name: 'mobile', views: 1 }, { date: '2026-12-23', name: 'mobile', views: 1 }], from: [], installs: [] });
  });
  it('an odd path or device is not stored, only the view is counted', async () => {
    const o = make(() => new Date('2026-12-22T01:00:00Z'));
    await hit(o, { path: '<script>', device: 'x' }); await hit(o, null);
    expect(await all(o)).toEqual({ daily: [{ date: '2026-12-22', views: 2, visits: 0 }], pages: [], devices: [], installs: [], from: [] });
  });
});

describe('들어온 경로', () => {
  it('counts entries by place and day, and ignores odd names', async () => {
    const o = make(() => new Date('2026-12-22T01:00:00Z'));
    for (const from of ['네이버 검색', '네이버 검색', '링크: 단톡방', 'X(트위터)', '<b>', 'a'.repeat(41), 3, undefined]) await hit(o, { from });
    expect((await all(o)).from).toEqual([{ date: '2026-12-22', name: '네이버 검색', views: 2 }, { date: '2026-12-22', name: 'X(트위터)', views: 1 }, { date: '2026-12-22', name: '링크: 단톡방', views: 1 }]);
  });
});

describe('바닥글 숫자', () => {
  it('gives only today and the total visits, by Korean date', async () => {
    let now = new Date('2026-12-22T01:00:00Z'); const o = make(() => now);
    await hit(o, { first: true }); await hit(o, { first: true }); now = new Date('2026-12-23T01:00:00Z'); await hit(o, { first: true }); await hit(o, { first: false });
    expect(await (await o.fetch(new Request('https://x/count'))).json()).toEqual({ today: 1, total: 3 });
  });
});

describe('도비가 확인하느라 연 방문 빼기', () => {
  it('the day before is fixed too, without taking the already fixed day off again', async () => {
    const db = new DatabaseSync(':memory:'), now = () => new Date('2026-12-23T04:00:00Z');
    db.exec(`CREATE TABLE fixes (id TEXT PRIMARY KEY); INSERT INTO fixes VALUES ('own-2026-12-23'); CREATE TABLE visits (date TEXT PRIMARY KEY, views INTEGER, visits INTEGER); INSERT INTO visits VALUES ('2026-12-22', 90, 39), ('2026-12-23', 200, 33);`);
    const o = new VisitCounter({ storage: { sql: { exec: (q, ...a) => { const rows = db.prepare(q).all(...(a as string[])); return { toArray: () => rows.map(r => ({ ...r })) }; } } } }, undefined, now);
    expect(await (await o.fetch(new Request('https://x/count'))).json()).toEqual({ today: 33, total: 67 });
  });
  it('takes them off that day once, however often the counter restarts, and never below zero', async () => {
    const db = new DatabaseSync(':memory:'), now = () => new Date('2026-12-23T04:00:00Z');
    const open = () => new VisitCounter({ storage: { sql: { exec: (q, ...a) => { const rows = db.prepare(q).all(...(a as string[])); return { toArray: () => rows.map(r => ({ ...r })) }; } } } }, undefined, now);
    db.exec(`CREATE TABLE visits (date TEXT PRIMARY KEY, views INTEGER, visits INTEGER); CREATE TABLE hits (date TEXT, kind TEXT, name TEXT, n INTEGER, PRIMARY KEY (date, kind, name));
      INSERT INTO visits VALUES ('2026-12-22', 90, 39), ('2026-12-23', 300, 80); INSERT INTO hits VALUES ('2026-12-22','page','/',50), ('2026-12-23','page','/',100), ('2026-12-23','page','/company/',80), ('2026-12-23','page','/deals/',1), ('2026-12-23','device','desktop',200), ('2026-12-23','device','mobile',100), ('2026-12-23','from','직접 또는 알 수 없음',60)`);
    open(); const o = open();
    expect(await (await o.fetch(new Request('https://x/count'))).json()).toEqual({ today: 36, total: 70 });
    expect(await all(o)).toEqual({ daily: [{ date: '2026-12-22', views: 84, visits: 34 }, { date: '2026-12-23', views: 182, visits: 36 }],
      pages: [{ date: '2026-12-22', name: '/', views: 47 }, { date: '2026-12-23', name: '/', views: 78 }, { date: '2026-12-23', name: '/company/', views: 4 }],
      devices: [{ date: '2026-12-23', name: 'mobile', views: 100 }, { date: '2026-12-23', name: 'desktop', views: 82 }], from: [{ date: '2026-12-23', name: '직접 또는 알 수 없음', views: 16 }], installs: [] });
  });
});

describe('홈 화면에 추가한 기기', () => {
  it('is added up by day and kind of phone, without counting as a page view', async () => {
    let now = new Date('2026-12-24T12:00:00Z'); const o = make(() => now);
    await hit(o, { install: 'android' }); await hit(o, { install: 'ios' }); now = new Date('2026-12-25T01:00:00Z'); await hit(o, { install: 'android' }); await hit(o, { install: 'toaster' });
    const x = await all(o); expect(x.daily).toEqual([]); expect(x.installs).toEqual([{ date: '2026-12-24', name: 'android', views: 1 }, { date: '2026-12-24', name: 'ios', views: 1 }, { date: '2026-12-25', name: 'android', views: 1 }]);
  });
});
