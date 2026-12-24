import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { collectSlot, wakeCollect } from '../../worker/src/clock';
const kst = (d: string, h: number) => new Date(Date.parse(`${d}T00:00:00+09:00`) + h * 3_600_000);

describe('제시간 수집', () => {
  it('is due at 7, 12, 16 and 19 on weekdays and at 7 and 19 on weekends, Korean time', () => {
    const due = (d: string) => Array.from({ length: 24 }, (_, h) => h).filter(h => collectSlot(kst(d, h)));
    expect(due('2026-12-24')).toEqual([7, 12, 16, 19]); expect(due('2026-12-28')).toEqual([7, 12, 16, 19]);   // 목, 월
    expect(due('2026-12-26')).toEqual([7, 19]); expect(due('2026-12-27')).toEqual([7, 19]);
    expect(collectSlot(new Date(kst('2026-12-24', 7).getTime() + 40_000))).toBe(true);
  });
  it('asks GitHub to run the collection on main', async () => {
    const f = vi.fn(async () => new Response(null, { status: 204 })); expect(await wakeCollect('tok', f as never, 0)).toBeUndefined();
    const [u, o] = f.mock.calls[0] as unknown as [string, RequestInit]; expect(u).toBe('https://api.github.com/repos/pjy9758-droid/ipo-dashboard/actions/workflows/update.yml/dispatches');
    expect(o.method).toBe('POST'); expect(o.body).toBe('{"ref":"main"}'); expect((o.headers as Record<string, string>).authorization).toBe('Bearer tok');
  });
  it('tries once more, then says why; an expired key is named as such and the key never shows', async () => {
    let n = 0; expect(await wakeCollect('tok', (async () => new Response(null, { status: n++ ? 204 : 502 })) as never, 0)).toBeUndefined(); expect(n).toBe(2);
    const m = await wakeCollect('tok', (async () => new Response('', { status: 401 })) as never, 0); expect(m).toContain('열쇠가 만료됐거나'); expect(m).not.toContain('tok');
    expect(await wakeCollect('tok', (async () => { throw new Error('x'); }) as never, 0)).toContain('깨우지 못했습니다');
  });
  it('the late GitHub schedule steps aside when a timely collection has run, and never holds back anything else', () => {
    const y = readFileSync('.github/workflows/update.yml', 'utf-8');
    expect(y).toMatch(/\n  gate:/); expect(y).toMatch(/collect:\n    needs: gate\n    if: github\.event_name != 'push' && needs\.gate\.outputs\.go == '1'/); expect(y).toMatch(/deploy:\n    needs: \[gate, collect\]\n    if: always\(\) && needs\.gate\.outputs\.go == '1' && /);
  });
});
