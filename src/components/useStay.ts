'use client';
import { useLayoutEffect, useRef } from 'react';

/** 눌러서 펼치는 줄: 위에 열려 있던 목록이 접혀도 누른 줄은 화면의 제자리에 있고, 새 목록이 화면 아래에 가리면 조금 올린다.
 *  돌려준 함수를 누른 순간에 부른다. state: 펼친 상태(바뀌면 다시 맞춘다), open: 펼쳤는지 */
export function useStay(state: unknown, open: boolean): (el: HTMLElement) => void {
  const pressed = useRef<{ el: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const was = pressed.current; if (!was) return;
    pressed.current = null;
    const r = was.el.getBoundingClientRect(), moved = Math.round(r.top - was.top), hidden = Math.min(was.top - 160, was.top + r.height + 420 - window.innerHeight);
    if (moved) window.scrollBy({ top: moved, behavior: 'instant' });
    if (open && r.height && hidden > 0) window.scrollBy({ top: hidden, behavior: 'smooth' });
  }, [state, open]);
  return el => { pressed.current = { el, top: el.getBoundingClientRect().top }; };
}
