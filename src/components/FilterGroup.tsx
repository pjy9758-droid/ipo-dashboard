'use client';
import { useState, type ReactNode } from 'react';
import s from './filtergroup.module.css';

/** 페이지 위 고르기 줄: 여러 FilterGroup을 담는다. more를 주면 폰에서 more 묶음을 접고, 단추에 지금 적용된 조건을 적는다 */
export function FilterBar({ children, more }: { children: ReactNode; more?: string[] }) {
  const [open, setOpen] = useState(false);
  if (!more) return <div className={s.bar} data-noprint="">{children}</div>;
  return (
    <div className={`${s.bar} ${open ? '' : s.folded}`} data-noprint="">
      {children}
      <button type="button" className={s.moreBtn} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '조건 접기' : <>조건 더 보기 {more.length > 0 && <small>{more.join(', ')}</small>}</>}</button>
    </div>
  );
}

/** 이름표와 그 선택지를 한 덩어리로 묶는다 (휴대폰에선 이름표 칸 + 선택지 칸 한 줄) */
export function FilterGroup({ label, children, aria, testId, newLine, more }: { label: string; children: ReactNode; aria?: string; testId?: string; newLine?: boolean; more?: boolean }) {
  return (
    <div className={newLine ? `${s.grp} ${s.newLine}` : s.grp} role="group" aria-label={aria ?? label} data-testid={testId} data-more={more ? '' : undefined}>
      <span className={s.lab} data-long={label.length > 3 ? '' : undefined}>{label}</span>
      <div className={s.opts}>{children}</div>
    </div>
  );
}
