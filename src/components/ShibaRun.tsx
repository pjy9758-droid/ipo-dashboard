'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DOG, FIELD, jump, newRun, score, step, type Run, type Stamp } from '@/lib/shiba-run';
import { runTop, sendRun, type Rank } from '@/lib/shiba-server';
import { CROWN, crownInk } from '@/lib/shiba-crown';
import s from './shibarun.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const RED = '#c8283e', INK = '#4e5968';

/** 도장이 없는 동안 걸어 들어오는 시바의 자리 (놀이판 단위) */
interface Walk { x: number; steps: number }
const PACE = 330;   // 출발점까지 걷는 빠르기

function draw(c: HTMLCanvasElement, r: Run, dog: HTMLImageElement, walk: Walk, crowns: number[]) {
  const g = c.getContext('2d'); if (!g) return;
  const k = c.clientWidth / FIELD.w * (window.devicePixelRatio || 1), W = Math.round(FIELD.w * k), H = Math.round(FIELD.h * k);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, FIELD.w, FIELD.h);
  const floor = FIELD.h - FIELD.ground;
  g.lineWidth = 1.5; g.strokeStyle = '#b0b8c1'; g.beginPath(); g.moveTo(0, floor); g.lineTo(FIELD.w, floor); g.stroke();
  g.strokeStyle = '#d1d6db'; g.setLineDash([6, 8]); g.lineDashOffset = r.things.length || r.time ? (r.time * r.speed) % 14 : 0;
  g.beginPath(); g.moveTo(0, floor + 7); g.lineTo(FIELD.w, floor + 7); g.stroke(); g.setLineDash([]);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 2.5;
  for (const t of r.things) {
    const cx = t.x + t.w / 2, cy = floor - t.y - t.h / 2, ok = t.kind === '승인';
    g.save(); g.translate(cx, cy); g.fillStyle = '#fff'; g.strokeStyle = ok ? RED : INK; g.beginPath();
    if (ok) { g.rotate(-0.2); g.arc(0, 0, t.w / 2 - 1.5, 0, Math.PI * 2); } else g.roundRect(-t.w / 2 + 1.5, -t.h / 2 + 1.5, t.w - 3, t.h - 3, 5);
    g.fill(); g.stroke(); g.fillStyle = ok ? RED : INK; g.font = `800 ${ok ? 15 : 16}px 'Pretendard Variable', system-ui, sans-serif`; g.fillText(t.kind, 0, 1); g.restore();
  }
  if (dog.complete && dog.naturalWidth) {
    const frame = r.y > 0 ? 2 : Math.floor((r.time || walk.steps) * 14) % 8;   // 공중에서는 발을 벌린 그림
    g.save(); g.imageSmoothingEnabled = false; g.translate(walk.x + DOG.w / 2, floor - r.y - DOG.h + 2); if (walk.x > DOG.x) g.scale(-1, 1);   // 오른쪽에서 올 때는 왼쪽을 본다
    g.drawImage(dog, frame * 94, 0, 94, 94, -DOG.w / 2, 0, DOG.w, DOG.h);
    const px = DOG.w * 0.234 / 11, lift = Math.sin((r.time || walk.steps) * 12) * 1.5;   // 바닥의 시바와 같은 크기와 자리
    crowns.filter(Boolean).forEach((rank, i) => CROWN.forEach((row, y) => [...row].forEach((c, x) => {
      if (c !== '.') { g.fillStyle = crownInk(c, rank); g.fillRect(DOG.w * (0.442 - 0.5) + x * px, DOG.h * (-0.275 - 0.165 * i) + y * px + lift, px + 0.1, px + 0.1); }
    })));
    g.restore();
  }
}

/** 시바 장애물 넘기: 미승인·철회 도장은 뛰어넘고 승인 도장은 먹는다. 시바는 바닥 띠에서 있던 자리(from, 화면 px)에서 출발점까지 걸어와 기다리고, 시작하기를 누르면 달린다 */
export function ShibaRun({ from, crowns, onRank, onClose }: { from?: number; /** 높이뛰기, 장애물 넘기 순서로 왕관을 쓰는 순위 */ crowns?: number[]; onRank?: (rank: number) => void; onClose: () => void }) {
  const [phase, setPhase] = useState<'enter' | 'ready' | 'run' | 'over'>('enter');
  const [points, setPoints] = useState(0), [top, setTop] = useState(0);
  const [end, setEnd] = useState<{ hit: Stamp; r?: Rank } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), board = useRef<HTMLDivElement>(null), run = useRef<Run>(null), walk = useRef<Walk>(null), endedAt = useRef(0), worn = useRef<number[]>([]);
  useEffect(() => { worn.current = crowns ?? []; }, [crowns]);

  const start = useCallback(() => { run.current = newRun(); setPoints(0); setEnd(null); setPhase('run'); }, []);
  const tap = useCallback(() => { if (phase === 'run' && run.current) jump(run.current); }, [phase]);

  useEffect(() => {
    let live = true; runTop().then(t => { if (live) setTop(t); });
    const back = document.activeElement as HTMLElement | null, was = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; box.current?.focus();
    return () => { live = false; document.body.style.overflow = was; back?.focus?.({ preventScroll: true }); };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { onClose(); return; }
      if ((e.code !== 'Space' && e.code !== 'ArrowUp') || (e.target as HTMLElement | null)?.tagName === 'BUTTON') return;
      e.preventDefault(); if (e.repeat) return;
      // 부딪힌 순간에 누르고 있던 손 때문에 결과가 바로 넘어가지 않게 잠깐 쉰다
      if (phase === 'over') { if (Date.now() - endedAt.current > 700) start(); } else tap();
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [phase, tap, start, onClose]);

  useEffect(() => {
    const dog = new Image(); dog.src = `${BASE}/shiba-walk.png`;
    let id = 0, last: number | undefined, done = false;
    const paint = (now: number) => {
      const r = run.current ?? newRun(), field = canvas.current?.getBoundingClientRect();
      const w = walk.current ??= { x: from === undefined || !field?.width ? FIELD.w : Math.max(-DOG.w, Math.min(FIELD.w, (from - field.left) / field.width * FIELD.w - DOG.w / 2)), steps: 0 };
      const dt = last === undefined ? 0 : Math.min(0.05, (now - last) / 1000); last = now;   // 다른 창에 다녀오면 그동안은 멈춘 것으로 친다
      if (phase === 'enter') {
        const gap = DOG.x - w.x, go = PACE * dt; w.steps += dt;
        if (Math.abs(gap) <= go) { w.x = DOG.x; w.steps = 0; setPhase('ready'); } else w.x += Math.sign(gap) * go;
      }
      if (phase === 'run' && !done) {
        step(r, dt);
        const p = score(r); setPoints(p);
        if (r.hit) {
          done = true;   // 한 판의 점수는 한 번만 보낸다
          setEnd({ hit: r.hit }); setPhase('over'); endedAt.current = Date.now();
          sendRun(p, Math.round(r.time * 1000)).then(x => { if (x && box.current && run.current === r) { setEnd(e => e && { ...e, r: x }); setTop(x.top ?? 0); onRank?.(x.rank); } });
        }
      }
      if (r.y > 0) board.current?.setAttribute('data-air', '1'); else board.current?.removeAttribute('data-air');
      if (canvas.current) draw(canvas.current, r, dog, w, worn.current);
      id = requestAnimationFrame(paint);
    };
    id = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(id);
  }, [phase, from, onRank]);

  return createPortal(
    // 놀이판 밖이나 길 아래를 눌러도 뛴다 (버튼은 빼고)
    <div className={s.veil} data-run={phase === 'run' ? '1' : undefined} onPointerDown={e => { if (!(e.target as HTMLElement).closest('button')) tap(); }}>
      <div className={s.box} role="dialog" aria-modal="true" aria-label="시바 장애물 넘기" tabIndex={-1} ref={box}>
        <header className={s.head}><b data-testid="run-score">{points.toLocaleString('ko-KR')}점</b>{top > 0 && <span>오늘 1위 {top.toLocaleString('ko-KR')}점</span>}
          <button type="button" className={s.close} aria-label="닫기" onClick={onClose}><svg viewBox="0 0 16 16" width="16" height="16"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button></header>
        <div className={s.field} ref={board} data-testid="run-board">
          <canvas ref={canvas} className={s.canvas} />
          {phase === 'ready' && <div className={s.ready}><span>회색 도장은 뛰어넘고 빨간 승인 도장은 먹으면 10점</span><button type="button" onClick={start}>시작하기</button></div>}
          {phase === 'over' && end && <div className={s.over} data-testid="run-over">
            <span>{end.hit} 도장에 걸렸습니다</span><b>{points.toLocaleString('ko-KR')}점</b>
            {end.r && <span>오늘 내 최고 {end.r.best.toLocaleString('ko-KR')}점</span>}
            {end.r && <span>오늘 {end.r.total.toLocaleString('ko-KR')}명 중 {end.r.rank.toLocaleString('ko-KR')}위</span>}
            <button type="button" onClick={start}>다시 하기</button></div>}
        </div>
        <p className={s.hint}><span className={s.pc}>화면이나 스페이스를 눌러 점프</span><span className={s.phone}>화면을 눌러 점프</span></p>
      </div>
    </div>, document.body);
}
