/** 시바 장애물 넘기의 규칙. 그림과 무관한 셈만 한다. 도장은 시바 앞 480칸에서 나타나므로 폰과 PC가 똑같이 어렵다 */
export const FIELD = { w: 480 };
export const DOG = { x: 40, w: 62, h: 62 };
export type Stamp = '미승인' | '철회' | '승인';
export interface Thing { kind: Stamp; x: number; /** 땅에서 아랫변까지 */ y: number; w: number; h: number }
export interface Run {
  time: number; speed: number; /** 발이 땅에서 뜬 높이 */ y: number; vy: number; things: Thing[]; caught: number; /** 끝나게 한 도장: 걸린 미승인·철회, 놓친 승인 */ hit?: Stamp;
  /** 다음 도장이 나올 때까지 남은 초 */ next: number; /** 착지 직전에 누른 것을 잠깐 기억한다 */ want: number; rest: number; rand: () => number;
}
const AIR = 0.7, PEAK = 105;                          // 떠 있는 시간(초)과 가장 높은 곳
const UP = 4 * PEAK / AIR, FALL = 2 * UP / AIR;
const TICK = 1 / 240, SLOW = 260, GAIN = 25,   // 빠르기: 1초마다 GAIN씩 끝없이 빨라진다
   HOLD = 0.12;

export const newRun = (rand: () => number = Math.random): Run => ({ time: 0, speed: SLOW, y: 0, vy: 0, things: [], caught: 0, next: 0.6, want: 0, rest: 0, rand });
export const score = (r: Run) => Math.floor(r.time * 10) + r.caught * 10;
export function jump(r: Run) { r.want = HOLD; }

function spawn(r: Run) {
  const ok = (x: number): Thing => ({ kind: '승인', x, y: 88, w: 44, h: 44 });
  if (r.rand() < 0.3) r.things.push(ok(FIELD.w));   // 승인 도장 혼자
  else {
    const kind = r.rand() < 0.5 ? '미승인' : '철회', w = kind === '미승인' ? 64 : 48;
    r.things.push({ kind, x: FIELD.w, y: 0, w, h: 32 });
    if (r.rand() < 0.35) r.things.push(ok(FIELD.w + w / 2 - 22));
  }
  // 뛰고 내려온 뒤 다시 뛸 틈은 늘 남긴다 (승인도 놓치면 끝이라 도장마다 한 번씩 뛸 수 있어야 한다). 20초쯤까지 틈이 좁아진다
  const hard = Math.min(1, r.time / 20);
  r.next = 1.05 - 0.22 * hard + r.rand() * (0.9 - 0.6 * hard);
}

/** 그림보다 조금 안쪽끼리 닿아야 부딪힌 것으로 본다 (억울하지 않게) */
const touches = (r: Run, t: Thing) => {
  const pad = t.kind === '승인' ? 0 : 5;
  return DOG.x + 18 < t.x + t.w - pad && DOG.x + DOG.w - 16 > t.x + pad && r.y + 2 < t.y + t.h - pad && r.y + DOG.h - 4 > t.y;
};

function tick(r: Run) {
  r.time += TICK; r.speed = SLOW + r.time * GAIN;
  if (r.want > 0) { if (r.y === 0) { r.vy = UP; r.want = 0; } else r.want -= TICK; }
  if (r.vy || r.y) { r.y += r.vy * TICK; r.vy -= FALL * TICK; if (r.y <= 0) { r.y = 0; r.vy = 0; } }
  r.next -= TICK; if (r.next <= 0) spawn(r);
  for (const t of r.things) t.x -= r.speed * TICK;
  r.things = r.things.filter(t => {
    if (t.x + t.w < -2400) return false;   // 넓은 화면에서는 시바 뒤로도 끝까지 흘러간다
    if (!touches(r, t)) { if (t.kind === '승인' && t.x + t.w < DOG.x + 18) r.hit ??= t.kind; return true; }   // 승인을 놓쳐도 끝
    if (t.kind === '승인') { r.caught++; return false; }
    r.hit ??= t.kind; return true;
  });
}
/** 화면 주사율과 무관하게 같은 간격으로 나누어 셈한다 */
export function step(r: Run, dt: number) {
  r.rest += dt;
  while (r.rest >= TICK - 1e-9 && !r.hit) { r.rest -= TICK; tick(r); }
}
