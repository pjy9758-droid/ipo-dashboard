'use client';
import { useEffect, useState } from 'react';

const PHONE = '(max-width: 640px)';
/** 휴대폰 너비인지. 눌러서 펼치는 목록처럼 화면이 뜬 뒤에 그리는 것에만 쓴다 */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE)?.matches);
  useEffect(() => { const m = window.matchMedia?.(PHONE); if (!m) return; const f = () => setPhone(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return phone;
}
