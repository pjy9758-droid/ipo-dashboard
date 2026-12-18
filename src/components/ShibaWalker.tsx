import s from './shiba.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** 유의사항 아래 띠를 오가는 시바. 94px 칸 8장짜리 걷기 시트를 1초에 한 바퀴 넘긴다 (꾸밈용: 클릭을 막지 않고 화면 읽기에서 빠진다) */
export function ShibaWalker() {
  return (
    <div className={s.track} aria-hidden="true">
      <div className={s.walker}>
        <div className={s.sprite} data-testid="shiba-sprite" style={{ backgroundImage: `url(${BASE}/shiba-walk.png)` }} />
      </div>
    </div>
  );
}
