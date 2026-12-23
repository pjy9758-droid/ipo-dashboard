'use client';
import { useState } from 'react';

/**
 * 폰에서는 더 짧게 시작하는 목록. PC는 first개, 폰은 phoneFirst개만 보이고(전역 CSS의 data-fold가 나머지를 숨김),
 * 폰에서 첫 '더 보기'는 first개까지, 그다음부터 step개씩 더 보인다
 */
export function useFold(first: number, phoneFirst: number, step: number) {
  const [n, setN] = useState<number | null>(null);   // null = 아직 안 펼침
  const shown = n ?? first;
  const phone = () => typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches;
  return {
    shown, reset: () => setN(null),
    fold: n === null ? phoneFirst : undefined,
    more: () => setN(n === null && phone() ? first : shown + step),
    /** 남은 수: PC에 보일 값과 폰에 보일 값 */
    left: (total: number) => ({ pc: total - shown, phone: total - (n === null ? phoneFirst : shown) }),
  };
}
