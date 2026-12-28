'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import s from './tablebox.module.css';

/** 긴 표의 상자: 표는 아래로 쭉 이어지고, 머리(thead 또는 data-head)는 메뉴 바로 아래에 붙어 따라온다.
    표가 상자에 맞으면 CSS의 sticky가 하고, 상자보다 넓어 옆으로 밀어야 할 때는 sticky가 듣지 않아 여기서 머리를 내려 준다 */
export function TableBox({ className = '', children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current; if (!box) return;
    let raf = 0;
    const place = () => {
      raf = 0;
      const head = box.querySelector<HTMLElement>('thead, [data-head]'); if (!head) return;
      const wide = box.scrollWidth > box.clientWidth + 1;
      if (wide) box.dataset.wide = ''; else delete box.dataset.wide;
      const stick = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stick')) || 0, r = box.getBoundingClientRect();
      const y = wide ? Math.round(Math.min(Math.max(0, stick - r.top), Math.max(0, r.height - head.offsetHeight))) : 0;
      head.style.transform = y ? `translateY(${y}px)` : '';
    };
    const later = () => { raf ||= requestAnimationFrame(place); };
    place();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(later) : null;
    ro?.observe(box); if (box.firstElementChild) ro?.observe(box.firstElementChild);
    window.addEventListener('scroll', later, { passive: true }); window.addEventListener('resize', later);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); window.removeEventListener('scroll', later); window.removeEventListener('resize', later); };
  }, []);
  return <div ref={ref} className={`${s.box} ${className}`} data-testid="table-box">{children}</div>;
}
