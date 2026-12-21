'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import s from './hscroll.module.css';

/** 넓은 표: 아래 가로 스크롤과 똑같이 움직이는 스크롤바를 표 위에도 하나 더 둔다 (넘칠 때만 보임) */
export function HScroll({ className, children }: { className?: string; children: ReactNode }) {
  const top = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [over, setOver] = useState(false);

  useEffect(() => {
    const b = body.current;
    if (!b) return;
    const measure = () => { setW(b.scrollWidth); setOver(b.scrollWidth > b.clientWidth + 1); };
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(b);
    if (b.firstElementChild) ro?.observe(b.firstElementChild);
    window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  const sync = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (from && to && to.scrollLeft !== from.scrollLeft) to.scrollLeft = from.scrollLeft;
  };

  return (
    <>
      <div ref={top} className={s.top} data-over={over || undefined} data-testid="hscroll-top" aria-hidden="true" onScroll={() => sync(top.current, body.current)}>
        <div style={{ width: w }} />
      </div>
      <div ref={body} className={className} data-hscroll="" data-testid="hscroll-body" onScroll={() => sync(body.current, top.current)}>
        {children}
      </div>
    </>
  );
}
