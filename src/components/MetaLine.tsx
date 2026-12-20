import type { ReactNode } from 'react';
import s from './metaline.module.css';

type Part = ReactNode | false | null | undefined;

/** 보조 정보 한 줄 (출처, 날짜, 시장, 주관사 등). 가운뎃점으로 잇지 않고 칸마다 간격을 둔다 */
export function MetaLine({ parts, className, testId }: { parts: Part[]; className?: string; testId?: string }) {
  const xs = parts.filter(p => p !== '' && p !== false && p != null);
  if (!xs.length) return null;
  return (
    <span className={`${s.meta} ${className ?? ''}`} data-testid={testId}>
      {xs.flatMap((p, i) => [...(i ? [' '] : []), <span key={i}>{p}</span>])}
    </span>
  );
}
