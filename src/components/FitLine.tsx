'use client';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { fitFontSize } from '@/lib/fit-text';

/** 제목을 한 줄로: 넘치면 줄바꿈 대신 글자를 줄인다 (CSS에 정한 크기가 최대, min이 최소) */
export function FitLine({ children, className, min = 16 }: { children: ReactNode; className?: string; min?: number }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '';
      const max = parseFloat(getComputedStyle(el).fontSize) || 0;
      const size = fitFontSize(el.scrollWidth, el.clientWidth, max, min);
      if (size < max) el.style.fontSize = `${size}px`;
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [children, min]);
  return <h1 ref={ref} className={className} data-fit="line" style={{ whiteSpace: 'nowrap', overflow: 'hidden' }}>{children}</h1>;
}
