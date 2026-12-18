'use client';
import { useEffect, useRef } from 'react';

/** 휴대폰에서 탭 줄이 옆으로 넘칠 때, 지금 페이지 탭이 보이도록 스크롤한다 */
export function NavScroll({ className, children, testId }: { className: string; children: React.ReactNode; testId?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current; const on = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (box && on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - box.clientWidth / 2 + on.offsetWidth / 2;
  }, []);
  return <div ref={ref} className={className} data-testid={testId}>{children}</div>;
}
