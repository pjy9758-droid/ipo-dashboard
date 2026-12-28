import { afterEach, describe, it, expect, vi } from 'vitest';
import type { DatabaseSync as Db } from 'node:sqlite';
import worker from '../../worker/src/index';
import { ChatMeter } from '../../worker/src/meter';
import { RESERVE_USD } from '../../worker/src/logic';

/** 진짜 SQLite와 진짜 Worker로 돌려 본다. 바깥(Claude, 사이트 데이터)만 가짜 */
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as { DatabaseSync: typeof Db };
const tick = () => new Promise(r => setTimeout(r, 1));
function slowKv(init: Record<string, string> = {}) {   // KV처럼 읽고 쓰는 데 시간이 걸린다
  const m = new Map(Object.entries(init));
  return { m, get: async (k: string) => { await tick(); return m.get(k) ?? null; }, put: async (k: string, v: string) => { await tick(); m.set(k, v); } };
}
function site(kvInit: Record<string, string> = {}) {
  const db = new DatabaseSync(':memory:'), kv = slowKv(kvInit);
  const sql = { exec: (q: string, ...a: unknown[]) => { const rows = db.prepare(q).all(...(a as string[])); return { toArray: () => rows.map(r => ({ ...r })) }; } };
  const meter = new ChatMeter({ storage: { sql } }, { CHAT_KV: kv });
  const env = { ANTHROPIC_API_KEY: 'test', CHAT_KV: kv, STATS_KEY: 'k', DATA_URL: 'https://data.test/d.json', METER: { idFromName: (n: string) => n, get: () => meter } };
  const later: Promise<unknown>[] = [], ctx = { waitUntil: (p: Promise<unknown>) => { later.push(p); } };
  const ask = (ip: string, question = '로봇 IPO 몇 건인가요', cid?: string) => worker.fetch(new Request('https://w.test/', { method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify({ question, cid }) }), env, ctx);
  const stats = async () => (await worker.fetch(new Request('https://w.test/stats', { headers: { 'x-stats-key': 'k' } }), env, ctx)).json() as Promise<{ questions: number; costUsd: number; refused: number }>;
  return { ask, stats, env, ctx, later, kv };
}
/** Claude 대신 답한다. 부른 횟수를 센다 */
function claude(o: { data?: number; status?: number; output?: number } = {}) {
  const n = { calls: 0 };
  vi.stubGlobal('fetch', async (u: string | URL | Request) => {
    await tick();
    const url = String(u instanceof Request ? u.url : u);
    if (url.startsWith('https://data.test')) return Response.json([], { status: o.data ?? 200 });
    n.calls++;
    if (o.status) return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'x' } }, { status: o.status });
    return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'x', content: [{ type: 'text', text: '3건입니다.' }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 0, output_tokens: o.output ?? 5000 } });
  });
  return n;
}
const month = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7);
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('AI 질문 한도: 한꺼번에 들어와도 지킨다', () => {
  it('one person sending 12 questions at once gets 3', async () => {
    const n = claude(), s = site();
    const codes = (await Promise.all(Array.from({ length: 12 }, () => s.ask('1.1.1.1')))).map(r => r.status);
    expect(codes.filter(c => c === 200)).toHaveLength(3); expect(codes.filter(c => c === 429)).toHaveLength(9);
    expect(n.calls).toBe(3);
  });
  it('40 people at once: never more in flight than the money left allows, and 30 in a day', async () => {
    const n = claude({ output: 0 }), s = site();
    await Promise.all(Array.from({ length: 40 }, (_, i) => s.ask(`a${i}`)));
    expect(n.calls).toBe(Math.floor(20 / RESERVE_USD));
    for (let i = 0; i < 20; i++) await s.ask(`b${i}`);
    expect(n.calls).toBe(30);
  });
  it('with little money left, only as many as it can pay for go through', async () => {
    const n = claude(), s = site({ [`cost:${month()}`]: String((20 - 2.5 * RESERVE_USD) * 1e6) });
    await Promise.all(Array.from({ length: 10 }, (_, i) => s.ask(`c${i}`)));
    expect(n.calls).toBe(2);
  });
});

describe('AI 질문 비용 기록', () => {
  it('adds up the real cost of questions answered at the same time, and gives the hold back', async () => {
    claude({ output: 5000 }); const s = site();   // 한 건 $0.10
    await Promise.all(Array.from({ length: 8 }, (_, i) => s.ask(`d${i}`)));
    const r = await s.stats();
    expect(r.questions).toBe(8); expect(r.costUsd).toBeCloseTo(0.8, 6);
  });
  it('carries over what this month already used before the move', async () => {
    claude(); const s = site({ [`cost:${month()}`]: '3000000', [`q:${month()}`]: '40' });
    await s.ask('e'); const r = await s.stats();
    expect(r.questions).toBe(41); expect(r.costUsd).toBeCloseTo(3.1, 6);
  });
  it('a failed question gives its hold back and answers with an error the page can read', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 11 * 60_000 });   // 앞 시험이 받아 둔 사이트 데이터(10분)를 쓰지 않게
    const s = site({ [`cost:${month()}`]: String((20 - 1.5 * RESERVE_USD) * 1e6) });
    claude({ data: 500 }); const a = await s.ask('f1'); expect(a.status).toBe(502); expect(a.headers.get('access-control-allow-origin')).toBeTruthy();
    claude({ status: 400 }); expect((await s.ask('f2')).status).toBe(502);
    const n = claude({ output: 0 }); expect((await s.ask('f3')).status).toBe(200); expect(n.calls).toBe(1);
  });
  it('keeps counting even if the visitor leaves before the answer', async () => {
    claude(); const s = site();
    const p = s.ask('g'); await p; expect(s.later).toHaveLength(1); await Promise.all(s.later);
    expect((await s.stats()).costUsd).toBeCloseTo(0.1, 6);
  });
});

describe('AI 질문 거절과 설정', () => {
  it('refusals sent at once all count, and block the visitor', async () => {
    const n = claude(), s = site();
    await Promise.all(Array.from({ length: 5 }, () => s.ask('h', '파이썬 코드 짜줘')));
    expect((await s.stats()).refused).toBe(5);
    expect((await s.ask('h')).status).toBe(429); expect(n.calls).toBe(0);
  });
  it('without the counter it does not call Claude at all', async () => {
    const n = claude(), s = site();
    const r = await worker.fetch(new Request('https://w.test/', { method: 'POST', body: JSON.stringify({ question: '로봇 IPO' }) }), { ...s.env, METER: undefined }, s.ctx);
    expect(r.status).toBe(503); expect(n.calls).toBe(0);
  });
});

describe('AI 질문: 억울하게 줄지 않고, 질문 내용은 남기지 않는다', () => {
  it('답을 못 만든 오류는 횟수에서 도로 뺀다', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 22 * 60_000 }); const s = site();
    claude({ data: 500 }); for (let i = 0; i < 4; i++) expect((await s.ask('r1', undefined, 'browser-r1')).status).toBe(502);
    claude({ output: 0 }); expect(await (await s.ask('r1', undefined, 'browser-r1')).json()).toMatchObject({ left: 2 });
  });
  it('전에 저장한 질문 앞부분을 지우고, 새 거절에도 적지 않는다', async () => {
    claude(); const s = site({ [`refusals:${month()}`]: JSON.stringify([{ day: '2026-12-21', kind: 'dev', q: '홈페이지 메뉴 바꿔줘' }]) });
    await s.ask('p1', '파이썬 코드 짜줘'); const r = JSON.stringify(await s.stats());
    expect(r).toContain('2026-12-21'); expect(r).not.toContain('홈페이지'); expect(r).not.toContain('파이썬'); expect(JSON.stringify([...s.kv.m])).not.toContain('홈페이지');
  });
});
