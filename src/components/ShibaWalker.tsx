import s from './shiba.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** 화면 맨 아래 좁은 띠를 천천히 오가는 시바 (꾸밈용: 클릭을 막지 않고, 화면 읽기에서 빠진다) */
export function ShibaWalker() {
  return (
    <div className={s.track} aria-hidden="true">
      <div className={s.walker}>
        <div className={s.flip}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={s.dog} src={`${BASE}/shiba.png`} alt="" width={34} height={52} />
        </div>
      </div>
    </div>
  );
}
