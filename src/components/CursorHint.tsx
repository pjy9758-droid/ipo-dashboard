'use client';
import { useEffect, useRef, useState } from 'react';
import s from './cursorhint.module.css';

/** 누르면 무슨 일이 생기는지: data-cursor를 적은 것, 회사로 가는 링크, 새 창으로 여는 원문, 표 머리의 정렬 단추, 펼침 단추. 메뉴와 바닥글은 뺀다 */
function labelOf(t: EventTarget | null): string {
  const el = t instanceof Element ? t.closest('[data-cursor], a[href*="/company/"], a[target="_blank"], th button, button[aria-expanded], tr[aria-expanded]') : null;
  if (!el || el.closest('nav, footer')) return '';
  const own = el.getAttribute('data-cursor');
  if (own) return `${own} →`;
  if (el.matches('th button')) return '정렬하기';
  if (el.matches('[aria-expanded]')) return el.matches('button') && /보기|접기/.test(el.textContent ?? '') ? '' : el.getAttribute('aria-expanded') === 'true' ? '접기' : '목록 보기 →';
  return el.getAttribute('target') === '_blank' ? '원문 보기 ↗' : '기업 보기 →';
}

/** PC: 누를 수 있는 곳에서 커서 옆을 따라다니는 꼬리표. 마우스가 없으면 나오지 않는다 */
export function CursorHint() {
  const [label, setLabel] = useState('');
  const box = useRef<HTMLSpanElement>(null), at = useRef({ x: 0, y: 0 });
  const place = () => {
    const e = box.current; if (!e) return;
    const { x, y } = at.current, w = e.offsetWidth, h = e.offsetHeight;   // 오른쪽 아래, 화면 끝에서는 반대쪽
    e.style.transform = `translate(${x + 16 + w > innerWidth - 8 ? x - w - 10 : x + 16}px, ${y + 18 + h > innerHeight - 8 ? y - h - 10 : y + 18}px)`;
  };
  useEffect(() => {
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
    const move = (e: Event) => { const p = e as PointerEvent; at.current = { x: p.clientX, y: p.clientY }; setLabel(labelOf(p.target)); place(); };
    const hide = () => setLabel('');
    document.addEventListener('pointermove', move); window.addEventListener('scroll', hide, { passive: true, capture: true }); document.documentElement.addEventListener('pointerleave', hide);
    return () => { document.removeEventListener('pointermove', move); window.removeEventListener('scroll', hide, { capture: true }); document.documentElement.removeEventListener('pointerleave', hide); };
  }, []);
  useEffect(place, [label]);
  return label ? <span ref={box} className={s.hint} data-testid="cursor-hint" data-noprint="" aria-hidden="true">{label}</span> : null;
}
