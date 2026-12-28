'use client';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Roll } from './RollNumber';
import { fitFontSize } from '@/lib/fit-text';

/** 제목(또는 부제 p)을 한 줄로: 넘치면 줄바꿈 대신 글자를 줄인다 (CSS에 정한 크기가 최대, min이 최소) */
export function FitLine({ children, className, min = 16, as: Tag = 'h1', testId }: { children: ReactNode; className?: string; min?: number; as?: 'h1' | 'p'; testId?: string }) {
  const ref = useRef<HTMLHeadingElement & HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = ''; el.style.whiteSpace = 'nowrap';
      const max = parseFloat(getComputedStyle(el).fontSize) || 0;
      const size = fitFontSize(el.scrollWidth, el.clientWidth, max, min);
      if (size < max) el.style.fontSize = `${size}px`;
      // 최소 크기로도 안 들어가면 잘리게 두지 않고 줄을 바꾼다
      if (el.scrollWidth > el.clientWidth + 1) el.style.whiteSpace = 'normal';
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    // 웹 글꼴이 늦게 오면 글 폭이 바뀌어도 상자 크기는 그대로라 다시 재지 않으므로, 글꼴이 오면 한 번 더 잰다
    let alive = true;
    (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready.then(() => { if (alive) fit(); });
    return () => { alive = false; ro?.disconnect(); };
  }, [children, min]);
  return <Tag ref={ref} className={className} data-fit="line" data-testid={testId}>{Tag === 'h1' ? <Roll>{children}</Roll> : children}</Tag>;
}
