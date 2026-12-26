'use client';
import { useEffect, useRef, useState } from 'react';

/** 선 그래프의 값들이 바뀌면 지금 보이는 값에서 새 값까지 조금씩 옮긴다 (SVG 좌표는 CSS 전환이 안 되는 브라우저가 있다) */
export function useTween(target: (number | null)[], ms = 500): (number | null)[] {
  const [shown, setShown] = useState(target);
  const now = useRef(target), goal = useRef(target), key = target.join();
  useEffect(() => { goal.current = target; });
  useEffect(() => {
    const from = now.current, to = goal.current; let id = 0, t0 = -1;
    if (from.join() === key) return;
    const put = (v: (number | null)[]) => { now.current = v; setShown(v); };
    const still = typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) { put(to); return; }
    const step = (t: number) => {
      if (t0 < 0) t0 = t;
      const p = Math.min(1, (t - t0) / ms), e = 1 - (1 - p) ** 3;
      put(p === 1 ? to : to.map((v, i) => { const a = from[i]; return v == null || a == null ? v : a + (v - a) * e; }));
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [key, ms]);
  return shown;
}
