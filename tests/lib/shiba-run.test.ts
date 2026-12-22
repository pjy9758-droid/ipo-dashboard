import { describe, it, expect } from 'vitest';
import { airTime, DOG, FIELD, jump, newRun, score, step, type Run, type Thing } from '@/lib/shiba-run';

/** 정해진 순서로 나오는 무작위 값 */
const seeded = (n: number) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
const DT = 1 / 60;
/** 뛰어야 하는 도장: 바닥의 미승인·철회(피하기), 위에 뜬 승인(먹기). 나머지는 가만히 있어야 한다 */
const needsJump = (t: Thing) => (t.kind === '승인') === (t.y > 0);
/** 장애물이 알맞게 가까워지면 뛰는 똑똑한 시바 */
function play(seed: number, seconds: number, clever = true): Run {
  const r = newRun(seeded(seed));
  for (let t = 0; t < seconds && !r.hit; t += DT) {
    const next = r.things.filter(x => x.x + x.w > DOG.x + 10 && needsJump(x)).sort((a, b) => a.x - b.x)[0];
    // 한가운데를 지날 때 꼭대기에 있도록
    if (clever && next && r.y === 0 && (next.x + next.w / 2 - (DOG.x + DOG.w / 2)) / r.speed <= airTime(r) / 2) jump(r);
    step(r, DT);
  }
  return r;
}

describe('시바 장애물 넘기 규칙', () => {
  it('standing still ends at the first stamp and says which one it was', () => {
    const r = play(1, 20, false);
    expect(['미승인', '철회', '승인']).toContain(r.hit); expect(r.time).toBeGreaterThan(1.5); expect(r.time).toBeLessThan(5);
    const was = score(r); step(r, 1); expect(score(r)).toBe(was);   // 끝난 뒤에는 움직이지 않는다
  });
  it('is always possible: well-timed jumps clear two minutes whatever comes', () => {
    for (let seed = 1; seed <= 40; seed++) expect(play(seed, 120).hit, `seed ${seed}`).toBeUndefined();
  });
  it('starts brisk: a stamp crosses the view in well under two seconds, and in half a second after 20 seconds', () => {
    const r = newRun(() => 0.5); expect(FIELD.w / r.speed).toBeLessThan(1.4); r.time = 20; step(r, DT); expect(FIELD.w / r.speed).toBeLessThan(0.5);
  });
  it('keeps getting faster, with no top speed', () => {
    const at = [1, 20, 40, 60, 90].map(t => play(3, t).speed);
    expect(at[1]).toBeGreaterThan(740); for (let i = 2; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1] + 400);
  });
  /** 오래 도는 판에서 나온 도장 묶음을 시간대별로 */
  const groups = (from: number, to: number) => {
    const out: Record<string, number> = {};
    for (let seed = 1; seed <= 20; seed++) {
      const r = newRun(seeded(seed)); r.time = from; const seen = new Set<Thing>();
      while (r.time < to) { r.hit = undefined; r.things = r.things.filter(t => t.x > DOG.x + 60); step(r, DT); const now = r.things.filter(t => !seen.has(t)); now.forEach(t => seen.add(t)); if (now.length) { const k = now.map(t => `${t.y > 0 ? '위' : '바닥'} ${t.kind === '승인' ? '승인' : '함정'}`).sort().join('+'); out[k] = (out[k] ?? 0) + 1; } }
    }
    return out;
  };
  it('mixes every kind of stamp from start to end: 승인 on the ground and in the air, traps on the ground and in the air', () => {
    for (const [from, to] of [[0, 30], [60, 90]]) {
      const g = groups(from, to), all = Object.values(g).reduce((a, b) => a + b, 0);
      for (const k of ['위 승인', '바닥 승인', '위 함정', '바닥 함정', '바닥 함정+위 승인', '바닥 승인+위 함정']) expect(g[k] / all, `${from}초 ${k}`).toBeGreaterThan(0.05);
      expect(Object.keys(g)).toHaveLength(6);   // 뛰어도 안 뛰어도 끝나는 묶음은 없다
      expect(g['바닥 함정+위 승인'] / all).toBeLessThan(0.25);
    }
  });
  it('a jump into a floating trap ends the run, staying down passes under it', () => {
    const put = (kind: Thing['kind'], y: number) => { const r = newRun(() => 0.5); r.things = [{ kind, x: DOG.x + 90, y, w: 44, h: y ? 44 : 32 }]; r.next = 99; return r; };
    const go = (r: Run, hop: boolean) => { if (hop) jump(r); for (let i = 0; i < 60; i++) step(r, DT); return r; };
    expect(go(put('철회', 88), true).hit).toBe('철회'); expect(go(put('철회', 88), false).hit).toBeUndefined();
    const eat = go(put('승인', 0), false); expect(eat.hit).toBeUndefined(); expect(eat.caught).toBe(1);
    expect(go(put('승인', 0), true).hit).toBe('승인');   // 바닥 승인을 뛰어넘으면 놓친 것
    expect(go(put('승인', 88), false).hit).toBe('승인');
  });
  it('the beat keeps getting quicker too, with no floor', () => {
    const count = (from: number) => Object.values(groups(from, from + 20)).reduce((a, b) => a + b, 0), n = [0, 30, 60, 100].map(count);
    for (let i = 1; i < n.length; i++) expect(n[i]).toBeGreaterThan(n[i - 1] * 1.25);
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
