import Link from 'next/link';
import s from './shiba.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** 유의사항 아래 띠를 오가는 시바. 94px 칸 8장짜리 걷기 시트를 1초에 한 바퀴 넘긴다 (누르면 숨은 관리자 페이지로 간다. 화면 읽기와 탭 이동에서는 빠진다) */
export function ShibaWalker() {
  return (
    <div className={s.track} aria-hidden="true">
      <Link href="/admin/" className={s.walker} tabIndex={-1}>
        <div className={s.sprite} data-testid="shiba-sprite" style={{ backgroundImage: `url(${BASE}/shiba-walk.png)` }} />
      </Link>
    </div>
  );
}
