'use client';
import { useEffect, useState } from 'react';

const PHONE = '(max-width: 640px)', NARROW = '(max-width: 960px)';
/** 휴대폰 너비인지. 눌러서 펼치는 목록처럼 화면이 뜬 뒤에 그리는 것에만 쓴다 */
export const usePhone = () => useMedia(PHONE);
/** 두 칸이 위아래로 쌓이는 너비인지 */
export const useNarrow = () => useMedia(NARROW);

function useMedia(q: string): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q)?.matches);
  useEffect(() => { const m = window.matchMedia?.(q); if (!m) return; const f = () => setOn(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return on;
}
