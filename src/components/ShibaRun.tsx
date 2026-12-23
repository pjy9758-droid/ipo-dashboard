'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { DOG, FIELD, jump, newRun, score, step, type Run, type Stamp } from '@/lib/shiba-run';
import { runTop, sendRun, sendSay, type Rank } from '@/lib/shiba-server';
import { CROWN, crownPic } from '@/lib/shiba-crown';
import s from './shibarun.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const RED = '#c8283e', INK = '#4e5968';

/** 도장이 없는 동안 걸어 들어오는 시바의 자리 (놀이판 단위) */
interface Walk { x: number; steps: number; pace: number }
const PACE = 330;   // 출발점까지 걷는 빠르기 (적어도)

const HIGH = 210, ROAD = 14;   // 그림의 높이와, 바닥에서 길까지
/** 화면 폭에 맞춘 보기. 폰과 PC 모두 시바 앞으로 보이는 거리는 같고(480), 넓은 화면은 시바 뒤쪽(left)이 더 보인다. 시바는 바닥에서 걷던 크기 그대로 */
export function view(width: number) { const k = Math.min(70.5 / DOG.w, width / FIELD.w) || 1; return { k, left: (width / k - FIELD.w) / 2 }; }

const pics = new Map<number, HTMLImageElement>();
const crown = (rank: number) => { let p = pics.get(rank); if (!p) { p = new Image(); p.src = crownPic(rank); pics.set(rank, p); } return p; };

function draw(c: HTMLCanvasElement, r: Run, dog: HTMLImageElement, walk: Walk, crowns: number[]) {
  const g = c.getContext('2d'); if (!g) return;
  const { k, left } = view(c.clientWidth), d = window.devicePixelRatio || 1, W = Math.round(c.clientWidth * d), H = Math.round(HIGH * k * d);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; c.style.height = `${HIGH * k}px`; }
  g.setTransform(k * d, 0, 0, k * d, left * k * d, 0); g.clearRect(-left, 0, FIELD.w + left * 2, HIGH);
  const floor = HIGH - ROAD;
  g.lineWidth = 1.5; g.strokeStyle = '#b0b8c1'; g.beginPath(); g.moveTo(-left, floor); g.lineTo(FIELD.w + left, floor); g.stroke();
  g.strokeStyle = '#d1d6db'; g.setLineDash([6, 8]); g.lineDashOffset = r.things.length || r.time ? (r.time * r.speed) % 14 : 0;
  g.beginPath(); g.moveTo(-left, floor + 7); g.lineTo(FIELD.w + left, floor + 7); g.stroke(); g.setLineDash([]);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 2.5;
  for (const t of r.things) {
    const cx = t.x + t.w / 2, cy = floor - t.y - t.h / 2, ok = t.kind === '승인', up = t.y > 0;
    g.save(); if (left > 1) g.globalAlpha = Math.max(0, Math.min(1, (FIELD.w - t.x) / 45));   // 넓은 화면에서는 길 한가운데서 나오므로 서서히 드러난다
    g.translate(cx, cy); g.fillStyle = '#fff'; g.strokeStyle = ok ? RED : INK; g.beginPath();
    if (up) { g.rotate(-0.2); g.arc(0, 0, t.w / 2 - 1.5, 0, Math.PI * 2); } else g.roundRect(-t.w / 2 + 1.5, -t.h / 2 + 1.5, t.w - 3, t.h - 3, 5);
    g.fill(); g.stroke(); g.fillStyle = ok ? RED : INK; g.font = `800 ${up ? (t.kind.length > 2 ? 12.5 : 15) : 16}px 'Pretendard Variable', system-ui, sans-serif`; g.fillText(t.kind, 0, 1); g.restore();
  }
  if (dog.complete && dog.naturalWidth) {
    const frame = r.y > 0 ? 2 : Math.floor((r.time || walk.steps) * 14) % 8;   // 공중에서는 발을 벌린 그림
    g.save(); g.imageSmoothingEnabled = false; g.translate(walk.x + DOG.w / 2, floor - r.y - DOG.h + 2); if (walk.x > DOG.x) g.scale(-1, 1);   // 오른쪽에서 올 때는 왼쪽을 본다
    g.drawImage(dog, frame * 94, 0, 94, 94, -DOG.w / 2, 0, DOG.w, DOG.h);
    const lift = Math.sin((r.time || walk.steps) * 12) * 1.5; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';   // 바닥의 시바와 같은 크기와 자리
    crowns.filter(Boolean).forEach((rank, i) => { const p = crown(rank); if (p.complete && p.naturalWidth) g.drawImage(p, DOG.w * (CROWN.x - 0.5), DOG.h * (CROWN.y - CROWN.up * i) + lift, DOG.w * CROWN.w, DOG.h * CROWN.h); });
    g.restore();
  }
}

/** 오늘 1위가 남긴 한마디. 1위에게만 쓰는 칸이 나온다 (오늘만 남고, 1위에서 내려오면 사라진다) */
function Say({ say, mine, onSaid }: { say: string; mine: boolean; onSaid: (x: string) => void }) {
  const [edit, setEdit] = useState(false), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); const x = await sendSay(text); setBusy(false);
    if ('error' in x) setErr(x.error); else { setErr(''); setEdit(false); onSaid(x.say); }
  };
  if (mine && (edit || !say)) return (
    <form className={s.sayForm} onSubmit={send}>
      <input aria-label="1위 한마디" placeholder="1위 한마디 (오늘만 보임)" maxLength={30} value={text} onChange={e => setText(e.target.value)} enterKeyHint="send" autoComplete="off" />
      <button type="submit" disabled={busy}>남기기</button>
      {err && <span role="alert">{err}</span>}
    </form>);
  if (!say) return null;
  return <p className={s.say}><span data-testid="run-say">1위 한마디 “{say}”</span>{mine && <button type="button" onClick={() => { setText(say); setEdit(true); }}>고치기</button>}</p>;
}

/** 시바 장애물 넘기: 승인 도장은 바닥이든 위든 모두 먹고 미승인·철회 도장은 모두 피한다. 놓쳐도 끝난다. 시바는 바닥 띠에서 있던 자리(from, 화면 px)에서 출발점까지 걸어와 기다리고, 시작하기를 누르면 달린다 */
export function ShibaRun({ from, crowns, onRank, onClose }: { from?: number; /** 높이뛰기, 장애물 넘기 순서로 왕관을 쓰는 순위 */ crowns?: number[]; onRank?: (rank: number) => void; onClose: () => void }) {
  const [phase, setPhase] = useState<'enter' | 'ready' | 'run' | 'over'>('enter');
  const [points, setPoints] = useState(0), [top, setTop] = useState(0), [say, setSay] = useState('');
  const [end, setEnd] = useState<{ hit: Stamp; r?: Rank } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), board = useRef<HTMLDivElement>(null), run = useRef<Run>(null), walk = useRef<Walk>(null), endedAt = useRef(0), worn = useRef<number[]>([]);
  useEffect(() => { worn.current = crowns ?? []; }, [crowns]);

  const start = useCallback(() => { run.current = newRun(); setPoints(0); setEnd(null); setPhase('run'); }, []);
  const tap = useCallback(() => { if (phase === 'run' && run.current) jump(run.current); }, [phase]);

  useEffect(() => {
    let live = true; runTop().then(t => { if (live) { setTop(t.top); setSay(t.say); } });
    const back = document.activeElement as HTMLElement | null, el = box.current;
    el?.focus({ preventScroll: true }); el?.scrollIntoView?.({ block: 'end' });   // 길은 바닥 띠의 맨 아래에 있다
    return () => { live = false; back?.focus?.({ preventScroll: true }); };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { onClose(); return; }
      if ((e.code !== 'Space' && e.code !== 'ArrowUp') || (e.target as HTMLElement | null)?.closest?.('button, input')) return;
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
      const w = walk.current ??= { x: from === undefined || !field?.width ? FIELD.w : (from - field.left) / view(field.width).k - view(field.width).left - DOG.w / 2, steps: 0, pace: PACE };
      if (!w.steps) w.pace = Math.max(PACE, Math.abs(DOG.x - w.x) / 1.2);   // 멀리 있어도 1초 남짓이면 닿게
      const dt = last === undefined ? 0 : Math.min(0.1, (now - last) / 1000); last = now;   // 다른 창에 다녀오면 그동안은 멈춘 것으로 친다
      if (phase === 'enter') {
        const gap = DOG.x - w.x, go = w.pace * dt; w.steps += dt;
        if (Math.abs(gap) <= go) { w.x = DOG.x; w.steps = 0; setPhase('ready'); } else w.x += Math.sign(gap) * go;
      }
      if (phase === 'run' && !done) {
        step(r, dt);
        const p = score(r); setPoints(p);
        if (r.hit) {
          done = true;   // 한 판의 점수는 한 번만 보낸다
          setEnd({ hit: r.hit }); setPhase('over'); endedAt.current = Date.now();
          sendRun(p, Math.round(r.time * 1000)).then(x => { if (x && box.current && run.current === r) { setEnd(e => e && { ...e, r: x }); setTop(x.top ?? 0); setSay(x.say ?? ''); onRank?.(x.rank); } });
        }
      }
      if (r.y > 0) board.current?.setAttribute('data-air', '1'); else board.current?.removeAttribute('data-air');
      if (canvas.current) draw(canvas.current, r, dog, w, worn.current);
      id = requestAnimationFrame(paint);
    };
    id = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(id);
  }, [phase, from, onRank]);

  const n = (x: number) => x.toLocaleString('ko-KR');
  return (
    // 화면 어디를 눌러도 뛴다 (버튼은 빼고). 놀이 중에는 page가 화면 전체를 덮어 다른 링크가 눌리지 않는다
    <div className={s.all} data-run={phase === 'run' ? '1' : undefined} onPointerDown={e => { if (!(e.target as HTMLElement).closest('button, input')) tap(); }}>
      <div className={s.page} data-testid="run-page" />
      <div className={s.stage} role="dialog" aria-label="시바 장애물 넘기" tabIndex={-1} ref={box}>
        <div ref={board} data-testid="run-board"><canvas ref={canvas} className={s.canvas} data-over={phase === 'over' ? '1' : undefined} /></div>
        <div className={s.view}>
          <header className={s.head}><b data-testid="run-score">{n(points)}점</b>{top > 0 && <span>오늘 1위 {n(top)}점</span>}
            <button type="button" className={s.close} aria-label="닫기" onClick={onClose}><svg viewBox="0 0 16 16" width="16" height="16"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button></header>
          {phase === 'ready' && <div className={s.panel}><span>빨간 승인은 모두 먹고 회색 도장은 모두 피하기</span>
            <span className={s.pc}>화면이나 스페이스를 눌러 점프</span><span className={s.phone}>화면을 눌러 점프</span><Say say={say} mine={false} onSaid={setSay} /><button type="button" onClick={start}>시작하기</button></div>}
          {phase === 'over' && end && <div className={s.panel} data-testid="run-over">
            <span>{end.hit === '승인' ? '승인 도장을 놓쳤습니다' : `${end.hit} 도장에 걸렸습니다`}</span><b>{n(points)}점</b>
            {end.r && <span>오늘 내 최고 {n(end.r.best)}점</span>}
            {end.r && <span>오늘 {n(end.r.total)}명 중 {n(end.r.rank)}위</span>}
            {end.r && <Say say={say} mine={end.r.rank === 1} onSaid={setSay} />}
            <button type="button" onClick={start}>다시 하기</button></div>}
        </div>
      </div>
    </div>
  );
}
