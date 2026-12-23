import { describe, it, expect } from 'vitest';
import type { DatabaseSync as Db } from 'node:sqlite';
import { ShibaJumps } from '../../worker/src/shiba';
import { cleanSay } from '../../worker/src/shiba-say';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as { DatabaseSync: typeof Db };
describe('1위 한마디 거르기', () => {
  it('keeps a short line, tidied to one line of 30 letters', () => {
    expect(cleanSay('  시바는  내가\n지킨다 ')).toEqual({ text: '시바는 내가 지킨다' });
    expect(cleanSay('가'.repeat(31))).toEqual({ error: '30자까지 쓸 수 있습니다.' });
    expect(cleanSay('😀'.repeat(30))).toHaveProperty('text');
    expect(cleanSay('승인\u202e\u200b만 먹자')).toEqual({ text: '승인만 먹자' });   // 글자 순서를 뒤집거나 안 보이는 글자는 뺀다
  });
  it('refuses nothing, links, contacts, swearing and stock tips', () => {
    for (const x of ['', '   ', 3, null, '\u200b']) expect(cleanSay(x)).toEqual({ error: '한마디를 적어 주십시오.' });
    for (const x of ['http://a.co', 'www.abc 오세요', 'abc.com 오세요', '네이버.한국', 'a@b.co', '010-1234-5678', '01012345678', '카톡 abc', '텔레그램방']) expect(cleanSay(x)).toEqual({ error: '링크와 연락처는 쓸 수 없습니다.' });
    for (const x of ['씨발', '씨 1 발', 'ㅅㅂ', '병-신', 'fuck']) expect(cleanSay(x)).toEqual({ error: '욕설이나 비방은 쓸 수 없습니다.' });
    for (const x of ['인터엑스 풀매수', '지금 사세요', '리딩방', '종목 추천']) expect(cleanSay(x)).toEqual({ error: '종목 추천이나 매매 권유는 쓸 수 없습니다.' });
    for (const x of ['시바 최고', '시바견 만세', '3,200점 넘어봐', '점심은 김밥']) expect(cleanSay(x)).toEqual({ text: x });
  });
});

describe('1위 한마디 (장애물 넘기)', () => {
  const setup = () => {
    const db = new DatabaseSync(':memory:'); let now = new Date('2026-12-23T03:00:00Z');
    const make = () => new ShibaJumps({ storage: { sql: { exec: (q, ...a) => { const rows = db.prepare(q).all(...(a as string[])); return { toArray: () => rows.map(r => ({ ...r })) }; } } } }, undefined, () => now);
    const call = async (o: ShibaJumps, path: string, body?: object) => { const r = await o.fetch(new Request(`https://x${path}`, body && { method: 'POST', body: JSON.stringify(body) })); return { status: r.status, ...(await r.json() as object) }; };
    return { make, call, at: (t: string) => { now = new Date(t); } };
  };
  const run = (cid: string, score: number) => ({ cid, score, ms: 60000 });
  it('only today\'s 1st may write; everyone sees it, also after a restart', async () => {
    const { make, call } = setup(); const o = make();
    await call(o, '/run', run('aaaa-1111', 400)); await call(o, '/run', run('bbbb-2222', 200));
    expect(await call(o, '/run/say', { cid: 'bbbb-2222', text: '나도' })).toEqual({ status: 403, error: '오늘 1위만 쓸 수 있습니다.' });
    expect(await call(o, '/run/say', { cid: 'cccc-3333', text: '나도' })).toMatchObject({ status: 403 });
    expect(await call(o, '/run/say', { cid: 'aaaa-1111', text: '덤벼라' })).toEqual({ status: 200, say: '덤벼라' });
    expect(await call(o, '/run/say', { cid: 'aaaa-1111', text: 'ㅅㅂ' })).toMatchObject({ status: 400 });
    expect(await call(make(), '/run')).toEqual({ status: 200, top: 400, total: 2, say: '덤벼라' });
    expect(await call(o, '/run', run('bbbb-2222', 210))).toMatchObject({ rank: 2, say: '덤벼라' });
  });
  it('goes away when someone beats the score, and the next day', async () => {
    const { make, call, at } = setup(); const o = make();
    await call(o, '/run', run('aaaa-1111', 400)); await call(o, '/run/say', { cid: 'aaaa-1111', text: '덤벼라' });
    const beat = await call(o, '/run', run('bbbb-2222', 500)); expect(beat).toMatchObject({ rank: 1 }); expect(beat).not.toHaveProperty('say');
    expect(await call(o, '/run/say', { cid: 'aaaa-1111', text: '다시' })).toMatchObject({ status: 403 });
    await call(o, '/run/say', { cid: 'bbbb-2222', text: '이겼다' }); at('2026-12-23T15:10:00Z');   // 한국 다음 날
    expect(await call(o, '/run')).toEqual({ status: 200, top: 0, total: 0 });
    await call(o, '/run', run('bbbb-2222', 10)); expect(await call(make(), '/run')).toEqual({ status: 200, top: 10, total: 1 });
  });
  it('can be changed a few times a day, and one taken down by the owner cannot be written again that day', async () => {
    const { make, call } = setup(); const o = make(); await call(o, '/run', run('aaaa-1111', 400));
    for (let i = 0; i < 5; i++) expect(await call(o, '/run/say', { cid: 'aaaa-1111', text: `한마디 ${i}` })).toMatchObject({ status: 200 });
    expect(await call(o, '/run/say', { cid: 'aaaa-1111', text: '또' })).toEqual({ status: 429, error: '오늘은 더 고칠 수 없습니다.' });
    expect(await call(o, '/run/say/clear', {})).toEqual({ status: 200, ok: true });
    expect(await call(make(), '/run')).toEqual({ status: 200, top: 400, total: 1 });
    expect(await call(make(), '/run/say', { cid: 'aaaa-1111', text: '또' })).toEqual({ status: 403, error: '오늘은 쓸 수 없습니다.' });
  });
});
