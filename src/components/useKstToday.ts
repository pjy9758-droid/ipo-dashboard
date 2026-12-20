'use client';
import { useEffect, useState } from 'react';
import { toKstDate } from '@/lib/dates';

/** '오늘'(한국 시각): 정적 페이지라 빌드한 날로 시작해, 브라우저에서 다시 읽고 자정·탭 복귀 때 넘긴다 */
export function useKstToday(buildToday: string): string {
  const [today, setToday] = useState(buildToday);
  useEffect(() => {
    const read = () => { const now = toKstDate(new Date().toISOString()); setToday(t => (now > t ? now : t)); };
    read();
    const KST = 9 * 3600e3, DAY = 86400e3;
    const id = setTimeout(read, DAY - ((Date.now() + KST) % DAY) + 1000);
    const onShow = () => { if (document.visibilityState === 'visible') read(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', onShow); };
  }, [today]);
  return today;
}
