'use client';
import { useState } from 'react';
import s from './shiba.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** 유의사항 아래 띠를 오가는 시바. 94px 칸 8장짜리 걷기 시트를 1초에 한 바퀴 넘긴다 (누르면 한 번 점프. 화면 읽기와 탭 이동에서는 빠진다) */
export function ShibaWalker() {
  const [jump, setJump] = useState(false);
  return (
    <div className={s.track} aria-hidden="true">
      <div className={s.walker}>
        <div className={s.hop} data-testid="shiba-hop" data-jump={jump ? '1' : undefined}
          onClick={() => setJump(true)} onAnimationEnd={() => setJump(false)}>
          <div className={s.sprite} data-testid="shiba-sprite" style={{ backgroundImage: `url(${BASE}/shiba-walk.png)` }} />
        </div>
      </div>
    </div>
  );
}
