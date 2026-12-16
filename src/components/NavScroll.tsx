'use client';
import { useEffect, useRef } from 'react';

/** 휴대폰에서 메뉴 줄이 옆으로 넘칠 때, 지금 페이지 메뉴가 보이도록 스크롤한다 */
export function NavScroll({ className, children }: { className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current; const on = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (box && on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - box.clientWidth / 2 + on.offsetWidth / 2;
  }, []);
  return <div ref={ref} className={className}>{children}</div>;
}
