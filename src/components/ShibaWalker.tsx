'use client';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { CROWN, crownInk, JUMP_CROWN, RUN_CROWN, saveCrown, savedCrown } from '@/lib/shiba-crown';
import { sendJump, type Rank } from '@/lib/shiba-server';
import { ShibaRun } from './ShibaRun';
import s from './shiba.module.css';

const MIN = 30;   // 가장 낮은 점프(px)
const TOP = 270;   // 가장 높은 점프(px). 폰은 유의사항 박스가 더 높아서, PC와 똑같게 여기서 막는다 (서버도 같은 값)
const PX_PER_CM = 96 / 2.54;   // CSS 규격의 1cm. 화면에서 실제로 뛴 높이를 cm로 적는다
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

function Crown({ rank, id, up }: { rank: number; id: string; up?: boolean }) {
  return (
    <svg className={s.crown} data-testid={id} data-on={rank || undefined} data-up={up ? '1' : undefined} viewBox="0 0 11 7" shapeRendering="crispEdges">
      {CROWN.flatMap((row, y) => [...row].map((c, x) => c !== '.' && <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={crownInk(c, rank)} />))}
    </svg>
  );
}

/** 유의사항 아래 띠를 오가는 시바. 94px 칸 8장짜리 걷기 시트를 1초에 한 바퀴 넘긴다.
 *  누르면 아무 높이로 한 번 점프(유의사항 박스 위로는 못 나간다)하고 뛴 높이와 오늘 순위를 옆에 띄운다. 오늘 1~3위인 동안 금·은·동 왕관을 쓰고, 장애물 넘기도 1~3위면 그 위에 하나 더 쓴다. 화면 읽기와 탭 이동에서는 빠진다 */
export function ShibaWalker() {
  const [jump, setJump] = useState<{ h: number; t: number } | null>(null);
  const [tip, setTip] = useState<{ cm: number; left: boolean; r?: Rank } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), turn = useRef(0);
  const [game, setGame] = useState<{ from: number } | null>(null);
  const walker = useRef<HTMLDivElement>(null);
  const [king, setKing] = useState(0), [runner, setRunner] = useState(0);   // 왕관을 쓰는 순위: 높이뛰기, 장애물 넘기 (0이면 없음)
  useEffect(() => {
    setKing(savedCrown(JUMP_CROWN)); setRunner(savedCrown(RUN_CROWN));
    return () => clearTimeout(timer.current);
  }, []);
  const close = useCallback(() => setGame(null), []);
  const ranked = useCallback((rank: number) => setRunner(saveCrown(RUN_CROWN, rank)), []);
  const hop = (e: MouseEvent<HTMLDivElement>) => {
    if (jump) return;   // 뛰는 중에는 높이를 바꾸지 않는다
    const lane = e.currentTarget.parentElement!.parentElement!, dog = e.currentTarget.getBoundingClientRect(), box = lane.getBoundingClientRect();
    const max = Math.max(MIN, Math.min(TOP, Math.floor(lane.clientHeight - e.currentTarget.offsetHeight * 1.32 - 6)));   // 머리 위에 뜬 왕관 자리와 여백까지 뺀다
    const h = Math.round(MIN + Math.random() * (max - MIN)), t = Math.round(550 * Math.sqrt(h / MIN));   // 높이 뛸수록 오래 떠 있다
    const cm = Math.round(h / PX_PER_CM * 10) / 10, me = ++turn.current;
    setJump({ h, t });
    setTip({ cm, left: dog.left + dog.width / 2 > box.left + box.width / 2 });   // 화면 오른쪽 반에 있으면 왼쪽에 띄워 잘리지 않게
    clearTimeout(timer.current); timer.current = setTimeout(() => setTip(null), t + 6000);
    sendJump(h).then(r => { if (r && me === turn.current) { setTip(x => x && { ...x, r }); setKing(saveCrown(JUMP_CROWN, r.rank)); } });
  };
  return (<>
    <div className={s.track} aria-hidden="true">
      <div className={s.walker} ref={walker} data-testid="shiba-walker" data-away={game ? '1' : undefined}>
        {tip && <div className={`${s.tip} ${tip.left ? s.tipLeft : ''}`}>
          <div data-testid="shiba-tip"><div className={s.top}><b>{tip.cm.toFixed(1)}cm</b>
            <button type="button" aria-label="시바 장애물 넘기" title="시바 장애물 넘기" tabIndex={-1} onClick={() => { const b = walker.current!.getBoundingClientRect(); setTip(null); setGame({ from: b.left + b.width / 2 }); }}>🚧</button></div>
          {tip.r && <span>오늘 내 최고 {tip.r.best.toFixed(1)}cm</span>}
          {tip.r && <span>오늘 {tip.r.total.toLocaleString('ko-KR')}명 중 {tip.r.rank.toLocaleString('ko-KR')}위</span>}</div>
        </div>}
        <div className={s.hop} data-testid="shiba-hop" data-jump={jump ? '1' : undefined}
          style={jump ? { '--jump': `${jump.h}px`, '--jump-time': `${jump.t}ms` } as CSSProperties : undefined}
          onClick={hop} onAnimationEnd={() => setJump(null)}>
          <div className={s.sprite} data-testid="shiba-sprite" style={{ backgroundImage: `url(${BASE}/shiba-walk.png)` }}>
            {/* 늘 그려 두고 보이기만 바꾼다: 나중에 끼우면 걷는 박자와 어긋난다 */}
            <Crown rank={king} id="shiba-crown" />
            <Crown rank={runner} id="shiba-crown-run" up={king > 0} />
          </div>
        </div>
      </div>
    </div>
    {game && <ShibaRun from={game.from} crowns={[king, runner]} onRank={ranked} onClose={close} />}
  </>);
}
