import type { ReactNode } from 'react';
import s from './filtergroup.module.css';

/** 페이지 위 고르기 줄: 여러 FilterGroup을 담는다 */
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className={s.bar} data-noprint="">{children}</div>;
}

/** 이름표와 그 선택지를 한 덩어리로 묶는다 (휴대폰에선 이름표 칸 + 선택지 칸 한 줄) */
export function FilterGroup({ label, children, aria, testId, newLine }: { label: string; children: ReactNode; aria?: string; testId?: string; newLine?: boolean }) {
  return (
    <div className={newLine ? `${s.grp} ${s.newLine}` : s.grp} role="group" aria-label={aria ?? label} data-testid={testId}>
      <span className={s.lab}>{label}</span>
      <div className={s.opts}>{children}</div>
    </div>
  );
}
