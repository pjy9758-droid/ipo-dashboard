'use client';
import { useState, type CSSProperties, type MouseEvent } from 'react';
import s from './shiba.module.css';

const MIN = 30;   // 가장 낮은 점프(px)
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** 유의사항 아래 띠를 오가는 시바. 94px 칸 8장짜리 걷기 시트를 1초에 한 바퀴 넘긴다 (누르면 아무 높이로 한 번 점프, 유의사항 박스 위로는 못 나간다. 화면 읽기와 탭 이동에서는 빠진다) */
export function ShibaWalker() {
  const [jump, setJump] = useState<{ h: number; t: number } | null>(null);
  const hop = (e: MouseEvent<HTMLDivElement>) => {
    if (jump) return;   // 뛰는 중에는 높이를 바꾸지 않는다
    const lane = e.currentTarget.parentElement!.parentElement!;
    const max = Math.max(MIN, lane.clientHeight - e.currentTarget.offsetHeight - 6);   // 6: 바닥 여백 2 + 머리 위 여백
    const h = Math.round(MIN + Math.random() * (max - MIN));
    setJump({ h, t: Math.round(550 * Math.sqrt(h / MIN)) });   // 높이 뛸수록 오래 떠 있다
  };
  return (
    <div className={s.track} aria-hidden="true">
      <div className={s.walker}>
        <div className={s.hop} data-testid="shiba-hop" data-jump={jump ? '1' : undefined}
          style={jump ? { '--jump': `${jump.h}px`, '--jump-time': `${jump.t}ms` } as CSSProperties : undefined}
          onClick={hop} onAnimationEnd={() => setJump(null)}>
          <div className={s.sprite} data-testid="shiba-sprite" style={{ backgroundImage: `url(${BASE}/shiba-walk.png)` }} />
        </div>
      </div>
    </div>
  );
}
