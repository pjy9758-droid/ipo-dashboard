import { describe, it, expect } from 'vitest';
import { JumpBoard, parseJump, ShibaJumps } from '../../worker/src/shiba';

describe('시바 점프 순위', () => {
  it('ranks each person by their best jump of the day', () => {
    const b = new JumpBoard('2026-12-22');
    expect(b.add('a', 100)).toEqual({ rank: 1, total: 1, best: 100, improved: true });
    expect(b.add('b', 150)).toEqual({ rank: 1, total: 2, best: 150, improved: true });
    expect(b.add('a', 60)).toEqual({ rank: 2, total: 2, best: 100, improved: false });   // 더 낮게 뛰면 최고 기록 그대로
    expect(b.add('a', 180)).toEqual({ rank: 1, total: 2, best: 180, improved: true });
    expect(b.add('c', 150)).toMatchObject({ rank: 2, total: 3 });                        // 같은 높이는 같은 순위
  });
  it('takes the pixels really jumped on screen and turns them into cm (96px = 2.54cm)', () => {
    expect(parseJump({ cid: 'abcd-1234-efgh', px: 227 })).toEqual({ cid: 'abcd-1234-efgh', cm: 6 });
    expect(parseJump({ cid: 'abcd-1234-efgh', px: 30 })).toEqual({ cid: 'abcd-1234-efgh', cm: 0.8 });
    for (const bad of [{ cid: 'abcd-1234-efgh', px: 601 }, { cid: 'abcd-1234-efgh', px: 29 }, { cid: 'abcd-1234-efgh', px: '100' }, { cid: 'abcd-1234-efgh', cm: 100 }, { cid: '<x>', px: 100 }, {}, null]) expect(parseJump(bad)).toBeNull();
  });
  it('no record goes above the common limit (270px, 7.1cm), including ones saved before the limit', () => {
    expect(parseJump({ cid: 'abcd-1234-efgh', px: 500 })!.cm).toBe(7.1);
    const b = new JumpBoard('2026-12-22', [{ cid: 'a', cm: 13.1 }]);
    expect(b.add('b', 7.1)).toMatchObject({ rank: 1, total: 2 });
  });
  it('keeps today only: a new day (Korean time) starts from zero, and a restart reloads today', async () => {
    const rows: { day: string; cid: string; cm: number }[] = [];
    const sql = { exec: (q: string, ...a: unknown[]) => {
      if (q.startsWith('INSERT')) { const i = rows.findIndex(r => r.day === a[0] && r.cid === a[1]); if (i >= 0) rows.splice(i, 1); rows.push({ day: a[0] as string, cid: a[1] as string, cm: a[2] as number }); }
      if (q.startsWith('DELETE')) for (let i = rows.length - 1; i >= 0; i--) if (rows[i].day !== a[0]) rows.splice(i, 1);
      return { toArray: () => (q.startsWith('SELECT') ? rows.filter(r => r.day === a[0]) : []) };
    } };
    let now = new Date('2026-12-22T14:00:00Z');   // 한국 23시
    const make = () => new ShibaJumps({ storage: { sql } }, undefined, () => now);
    const post = async (o: ShibaJumps, cid: string, px: number) => (await o.fetch(new Request('https://x/jump', { method: 'POST', body: JSON.stringify({ cid, px }) }))).json();
    const o = make(); await post(o, 'aaaa-1111', 100);
    expect(await post(make(), 'bbbb-2222', 50)).toMatchObject({ rank: 2, total: 2 });
    now = new Date('2026-12-22T15:30:00Z');       // 한국 다음 날 0시 반
    expect(await post(o, 'bbbb-2222', 50)).toMatchObject({ rank: 1, total: 1 });
    expect(rows).toHaveLength(1);
  });
});
