'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import s from './slideline.module.css';

type Spot = { x: number; y: number; w: number };
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
/** 메뉴 하위 탭은 화면이 바뀌며 새로 그려진다: 떠난 자리를 잠깐 기억해 새 화면에서 이어 움직인다 */
const left: Record<string, { spot: Spot; at: number }> = {};

/** 누른 메뉴에 회색 불이 잠깐 들어왔다 꺼진다. 누르면 화면이 바뀌는 메뉴도 있어 body에 띄운다 */
function press(el: HTMLElement) {
  if (typeof el.animate !== 'function') return;
  const r = el.getBoundingClientRect(), f = document.createElement('span'), round = parseFloat(getComputedStyle(el).borderRadius) || 0;
  const x = round ? 0 : 6, y = round ? 0 : 4;   // 알약 단추는 제 모양대로, 글자만 있는 메뉴는 조금 넓게
  f.dataset.press = ''; f.setAttribute('aria-hidden', 'true'); f.className = s.press;
  Object.assign(f.style, { left: `${r.left - x}px`, top: `${r.top - y}px`, width: `${r.width + 2 * x}px`, height: `${r.height + 2 * y}px`, borderRadius: `${round || 8}px` });
  document.body.appendChild(f);
  f.animate([{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }).onfinish = () => f.remove();
}

/** 고른 탭 밑의 검은 줄. 부모 안에서 고른 것(aria-selected, aria-current)을 찾아 그 밑에 놓고, 바뀌면 미끄러져 간다.
    on: 다른 표시를 따라갈 때, gap: 글자에서 띄울 거리. pick: 하나만 고르는 선택지(aria-pressed)의 빨간 줄. 부모는 position: relative (pick은 globals.css가 붙인다). 스크립트가 돌기 전에는 탭 자신의 밑줄이 보이고, 부모에 data-slid가 붙으면 이 줄이 맡는다 */
export function SlideLine({ memo, pick, on = pick ? '[aria-pressed="true"]:not([data-check])' : '[aria-selected="true"], [aria-current="page"]', gap = 0 }: { memo?: string; pick?: boolean; on?: string; gap?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef<{ el: HTMLElement; spot: Spot } | null>(null);
  const place = () => {
    const bar = ref.current, box = bar?.parentElement; if (!bar || !box) return;
    const el = box.querySelector<HTMLElement>(on);
    box.dataset.slid = ''; bar.hidden = !el;
    if (!el) { prev.current = null; return; }
    // 기준은 줄이 실제로 걸린 상자 (PC 위 메뉴의 .links는 상자가 없어 .nav가 기준이 된다)
    const base = (bar.offsetParent as HTMLElement | null) ?? box, b = base.getBoundingClientRect(), r = el.getBoundingClientRect();
    const to: Spot = { x: r.left - b.left - base.clientLeft + base.scrollLeft, y: r.bottom - b.top - base.clientTop + base.scrollTop - 2 + gap, w: r.width };
    const old = memo && !prev.current && left[memo] && performance.now() - left[memo].at < 500 ? left[memo].spot : prev.current && prev.current.el !== el ? prev.current.spot : null;
    prev.current = { el, spot: to };
    const css = (p: Spot) => ({ left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px` });
    Object.assign(bar.style, css(to));
    if (old && to.w && typeof bar.animate === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) bar.animate([css(old), css(to)], { duration: 280, easing: 'cubic-bezier(.25, .8, .25, 1)' });
  };
  useLayout(place);   // 건수가 바뀌어 탭이 밀려도 따라가도록 그릴 때마다 잰다
  useLayout(() => {
    const box = ref.current?.parentElement;
    const ro = typeof ResizeObserver === 'undefined' || !box ? null : new ResizeObserver(place);
    if (ro && box) for (const e of [box, ...box.querySelectorAll('[role="tab"], a, button[aria-pressed]')]) ro.observe(e);
    // 위 메뉴는 줄 밖의 'AI에게 묻기'(휴대폰)까지 함께 맡는다
    const area = box?.closest('nav') ?? box;
    const onClick = (e: MouseEvent) => { const el = (e.target as HTMLElement).closest<HTMLElement>('a, [role="tab"]'); if (el && area?.contains(el) && !('noPress' in el.dataset)) press(el); };
    area?.addEventListener('click', onClick as EventListener);
    return () => { ro?.disconnect(); area?.removeEventListener('click', onClick as EventListener); if (memo && prev.current) left[memo] = { spot: prev.current.spot, at: performance.now() }; };
  }, [memo]);
  return <span ref={ref} hidden data-slide={pick ? 'pick' : ''} aria-hidden="true" className={pick ? `${s.line} ${s.pick}` : s.line} />;
}
