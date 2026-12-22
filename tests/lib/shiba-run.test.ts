import { describe, it, expect } from 'vitest';
import { DOG, FIELD, jump, newRun, score, step, type Run } from '@/lib/shiba-run';

/** 정해진 순서로 나오는 무작위 값 */
const seeded = (n: number) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
const DT = 1 / 60;
/** 장애물이 알맞게 가까워지면 뛰는 똑똑한 시바 */
function play(seed: number, seconds: number, clever = true): Run {
  const r = newRun(seeded(seed));
  for (let t = 0; t < seconds && !r.hit; t += DT) {
    const next = r.things.filter(x => x.kind !== '승인' && x.x + x.w > DOG.x + 10).sort((a, b) => a.x - b.x)[0];
    // 장애물 한가운데를 지날 때 꼭대기에 있도록
    if (clever && next && (next.x + next.w / 2 - (DOG.x + DOG.w / 2)) / r.speed <= 0.35) jump(r);
    step(r, DT);
  }
  return r;
}

describe('시바 장애물 넘기 규칙', () => {
  it('standing still ends at the first stamp and says which one it was', () => {
    const r = play(1, 20, false);
    expect(['미승인', '철회']).toContain(r.hit); expect(r.time).toBeGreaterThan(1.5); expect(r.time).toBeLessThan(5);
    const was = score(r); step(r, 1); expect(score(r)).toBe(was);   // 끝난 뒤에는 움직이지 않는다
  });
  it('is always possible: well-timed jumps clear two minutes whatever comes', () => {
    for (let seed = 1; seed <= 40; seed++) expect(play(seed, 120).hit, `seed ${seed}`).toBeUndefined();
  });
  it('gets faster up to a limit', () => {
    const a = play(3, 1), b = play(3, 15), c = play(3, 119);
    expect(b.speed).toBeGreaterThan(a.speed * 1.6); expect(c.speed).toBeGreaterThan(700); expect(c.speed).toBeLessThanOrEqual(780);
  });
  it('gives 10 points a second and 10 for each 승인 stamp caught in the air', () => {
    const r = newRun(() => 0.5); r.things = [{ kind: '승인', x: DOG.x, y: 80, w: 44, h: 44 }]; r.next = 99;
    step(r, DT); expect(r.caught).toBe(0);                       // 땅에서는 안 닿는다
    r.things[0].x = DOG.x + 100; jump(r); for (let i = 0; i < 24; i++) step(r, DT);
    expect(r.caught).toBe(1); expect(r.things).toHaveLength(0); expect(score(r)).toBe(Math.floor(r.time * 10) + 10);
  });
  it('jumps only from the ground, but a tap just before landing still counts', () => {
    const r = newRun(() => 0.5); r.next = 99; jump(r); for (let i = 0; i < 10; i++) step(r, DT);
    const v = r.vy; jump(r); step(r, DT); expect(r.vy).toBeLessThan(v);
    while (r.y > 12 || r.vy > 0) step(r, DT);
    jump(r); for (let i = 0; i < 6; i++) step(r, DT); expect(r.vy).toBeGreaterThan(0);
  });
  it('plays the same however often the screen refreshes', () => {
    const at = (hz: number) => { const r = newRun(seeded(7)); for (let i = 0; i < hz; i++) step(r, 1 / hz); return r; };
    expect(at(144).things[0]?.x ?? 0).toBeCloseTo(at(30).things[0]?.x ?? 0, 0); expect(FIELD.w).toBe(480);
  });
});
