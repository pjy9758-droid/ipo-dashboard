'use client';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { todayKst } from '@/lib/dates';
import { sendJump, type Rank } from '@/lib/shiba-server';
import { ShibaDoor, ShibaRun } from './ShibaRun';
import s from './shiba.module.css';

const MIN = 30;   // 가장 낮은 점프(px)
const TOP = 270;   // 가장 높은 점프(px). 폰은 유의사항 박스가 더 높아서, PC와 똑같게 여기서 막는다 (서버도 같은 값)
const PX_PER_CM = 96 / 2.54;   // CSS 규격의 1cm. 화면에서 실제로 뛴 높이를 cm로 적는다
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** 도트 왕관 (K 테두리, G 몸통, R 보석) */
const CROWN = ['.K...K...K.', 'KGK.KGK.KGK', 'KGGKGGGKGGK', 'KGGGGGGGGGK', 'KGGRGGGRGGK', 'KGGGGGGGGGK', 'KKKKKKKKKKK'];
const INK: Record<string, string> = { K: '#2a1a12', R: '#c8283e' };
const METAL = ['', '#ffc83d', '#c9d1da', '#cd7f3c'];   // 1위 금, 2위 은, 3위 동
const CROWN_KEY = 'shiba-crown';   // 날짜와 순위 (다른 화면으로 옮겨도 쓰고 있게)

/** 유의사항 아래 띠를 오가는 시바. 94px 칸 8장짜리 걷기 시트를 1초에 한 바퀴 넘긴다.
 *  누르면 아무 높이로 한 번 점프(유의사항 박스 위로는 못 나간다)하고 뛴 높이와 오늘 순위를 옆에 띄운다. 오늘 1~3위인 동안 금·은·동 왕관을 쓴다. 화면 읽기와 탭 이동에서는 빠진다 */
export function ShibaWalker() {
  const [jump, setJump] = useState<{ h: number; t: number } | null>(null);
  const [tip, setTip] = useState<{ cm: number; left: boolean; r?: Rank } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), turn = useRef(0);
  const [door, setDoor] = useState<{ left: boolean } | null>(null);   // 점프한 사람에게만 잠깐 보이는 장애물 넘기 버튼
  const [game, setGame] = useState<{ from: number } | null>(null);
  const walker = useRef<HTMLDivElement>(null), doorTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [king, setKing] = useState(0);   // 왕관을 쓰는 순위 (0이면 없음)
  useEffect(() => {
    try { const [day, rank] = (localStorage.getItem(CROWN_KEY) ?? '').split(' '); if (day === todayKst() && METAL[Number(rank)]) setKing(Number(rank)); } catch { /* 저장소를 막아 둔 브라우저 */ }
    return () => { clearTimeout(timer.current); clearTimeout(doorTimer.current); };
  }, []);
  const close = useCallback(() => setGame(null), []);
  const crown = (rank: number) => {
    const on = rank <= 3;
    setKing(on ? rank : 0);
    try { if (on) localStorage.setItem(CROWN_KEY, `${todayKst()} ${rank}`); else localStorage.removeItem(CROWN_KEY); } catch { /* 저장소를 막아 둔 브라우저 */ }
  };
  const hop = (e: MouseEvent<HTMLDivElement>) => {
    if (jump) return;   // 뛰는 중에는 높이를 바꾸지 않는다
    const lane = e.currentTarget.parentElement!.parentElement!, dog = e.currentTarget.getBoundingClientRect(), box = lane.getBoundingClientRect();
    const max = Math.max(MIN, Math.min(TOP, Math.floor(lane.clientHeight - e.currentTarget.offsetHeight * 1.32 - 6)));   // 머리 위에 뜬 왕관 자리와 여백까지 뺀다
    const h = Math.round(MIN + Math.random() * (max - MIN)), t = Math.round(550 * Math.sqrt(h / MIN));   // 높이 뛸수록 오래 떠 있다
    const cm = Math.round(h / PX_PER_CM * 10) / 10, me = ++turn.current;
    setJump({ h, t });
    const right = dog.left + dog.width / 2 > box.left + box.width / 2;
    setTip({ cm, left: right }); setDoor({ left: right });   // 버튼은 시바와 반대쪽 구석에
    clearTimeout(doorTimer.current); doorTimer.current = setTimeout(() => setDoor(null), t + 8000);   // 화면 오른쪽 반에 있으면 왼쪽에 띄워 잘리지 않게
    clearTimeout(timer.current); timer.current = setTimeout(() => setTip(null), t + 4000);
    sendJump(h).then(r => { if (r && me === turn.current) { setTip(x => x && { ...x, r }); crown(r.rank); } });
  };
  return (
    <div className={s.track} aria-hidden="true">
      <div className={s.walker} ref={walker} data-testid="shiba-walker" data-away={game ? '1' : undefined}>
        {tip && <div className={`${s.tip} ${tip.left ? s.tipLeft : ''}`} data-testid="shiba-tip">
          <b>{tip.cm.toFixed(1)}cm</b>
          {tip.r && <span>오늘 내 최고 {tip.r.best.toFixed(1)}cm</span>}
          {tip.r && <span>오늘 {tip.r.total.toLocaleString('ko-KR')}명 중 {tip.r.rank.toLocaleString('ko-KR')}위</span>}
        </div>}
        <div className={s.hop} data-testid="shiba-hop" data-jump={jump ? '1' : undefined}
          style={jump ? { '--jump': `${jump.h}px`, '--jump-time': `${jump.t}ms` } as CSSProperties : undefined}
          onClick={hop} onAnimationEnd={() => setJump(null)}>
          <div className={s.sprite} data-testid="shiba-sprite" style={{ backgroundImage: `url(${BASE}/shiba-walk.png)` }}>
            {/* 늘 그려 두고 보이기만 바꾼다: 나중에 끼우면 걷는 박자와 어긋난다 */}
            <svg className={s.crown} data-testid="shiba-crown" data-on={king || undefined} viewBox="0 0 11 7" shapeRendering="crispEdges">
              {CROWN.flatMap((row, y) => [...row].map((c, x) => c !== '.' && <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={INK[c] ?? METAL[king || 1]} />))}
            </svg>
          </div>
        </div>
      </div>
      {door && !game && <ShibaDoor left={door.left} onOpen={() => { const b = walker.current!.getBoundingClientRect(); setTip(null); setDoor(null); setGame({ from: b.left + b.width / 2 }); }} />}
      {game && <ShibaRun from={game.from} onClose={close} />}
    </div>
  );
}
