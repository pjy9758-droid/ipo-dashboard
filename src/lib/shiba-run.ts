/** 시바 장애물 넘기의 규칙. 그림과 무관한 셈만 한다. 도장은 시바 앞 480칸에서 나타나므로 폰과 PC가 똑같이 어렵다 */
export const FIELD = { w: 480 };
export const DOG = { x: 40, w: 62, h: 62 };
export type Stamp = '미승인' | '철회' | '승인';
export interface Thing { kind: Stamp; x: number; /** 땅에서 아랫변까지 */ y: number; w: number; h: number }
export interface Run {
  time: number; speed: number; /** 발이 땅에서 뜬 높이 */ y: number; vy: number; fall: number; things: Thing[]; caught: number; /** 끝나게 한 도장: 걸린 미승인·철회, 놓친 승인 */ hit?: Stamp;
  /** 다음 도장이 나올 때까지 남은 초 */ next: number; /** 착지 직전에 누른 것을 잠깐 기억한다 */ want: number; rest: number; rand: () => number;
}
const AIR = 0.62, PEAK = 105;   // 처음에 떠 있는 시간(초)과 가장 높은 곳
const TICK = 1 / 240, SLOW = 360, GAIN = 32,   // 빠르기: 1초마다 GAIN씩 끝없이 빨라진다
   HOLD = 0.12;

/** 박자: 오래 버틸수록 도장이 더 자주 나오고, 그만큼 점프도 짧고 빨라진다 (30초에 2배, 끝없이) */
const beat = (r: Run) => 1 + r.time / 30;
export const airTime = (r: Run) => AIR / beat(r);

export const newRun = (rand: () => number = Math.random): Run => ({ time: 0, speed: SLOW, y: 0, vy: 0, fall: 0, things: [], caught: 0, next: 0.6, want: 0, rest: 0, rand });
export const score = (r: Run) => Math.floor(r.time * 10) + r.caught * 10;
export function jump(r: Run) { r.want = HOLD / beat(r); }

/** 바닥의 네모와 위에 뜬 동그라미. 승인은 모두 먹고 미승인·철회는 모두 피해야 하므로, 뛰어야 할 묶음과 가만히 있어야 할 묶음만 낸다 */
const MIX: [number, 'ok' | 'bad' | '', 'ok' | 'bad' | ''][] = [   // 나올 몫, 바닥, 위
  [0.24, 'bad', ''], [0.18, '', 'ok'], [0.13, 'bad', 'ok'],       // 뛰기
  [0.17, 'ok', ''], [0.15, '', 'bad'], [0.13, 'ok', 'bad'],       // 가만히
];
function spawn(r: Run) {
  let p = r.rand(); const [, low, high] = MIX.find(([share]) => (p -= share) < 0) ?? MIX[0];
  const name = (x: string): Stamp => (x === 'ok' ? '승인' : r.rand() < 0.5 ? '미승인' : '철회');
  let mid = FIELD.w + 22;
  if (low) { const kind = name(low), w = kind === '미승인' ? 64 : 48; r.things.push({ kind, x: FIELD.w, y: 0, w, h: 32 }); mid = FIELD.w + w / 2; }
  if (high) r.things.push({ kind: name(high), x: mid - 22, y: 88, w: 44, h: 44 });
  // 뛰고 내려온 뒤 다시 뛸 틈은 늘 남긴다. 20초까지 틈이 좁아지고, 그 뒤로도 박자를 따라 계속 줄어든다
  const hard = Math.min(1, r.time / 20);
  r.next = (0.92 - 0.18 * hard + r.rand() * (0.7 - 0.45 * hard)) / beat(r);
}

/** 그림보다 조금 안쪽끼리 닿아야 부딪힌 것으로 본다 (억울하지 않게) */
const touches = (r: Run, t: Thing) => {
  const pad = t.kind === '승인' ? 0 : 5;
  return DOG.x + 18 < t.x + t.w - pad && DOG.x + DOG.w - 16 > t.x + pad && r.y + 2 < t.y + t.h - pad && r.y + DOG.h - 4 > t.y;
};

function tick(r: Run) {
  r.time += TICK; r.speed = SLOW + r.time * GAIN;
  if (r.want > 0) { if (r.y === 0) { const t = airTime(r); r.vy = 4 * PEAK / t; r.fall = 2 * r.vy / t; r.want = 0; } else r.want -= TICK; }
  if (r.vy || r.y) { r.y += r.vy * TICK; r.vy -= r.fall * TICK; if (r.y <= 0) { r.y = 0; r.vy = 0; } }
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
