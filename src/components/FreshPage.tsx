'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '', BUILD = process.env.NEXT_PUBLIC_BUILD ?? '';
const AWAY = 5 * 60_000;   // 이만큼 떠나 있다 돌아오면 다시 확인한다
const TRIED = 'fresh-tried';

/** 하던 일이 있으면 새로 고치지 않는다: 놀이나 열린 창, 쓰던 글 */
const busy = () => !!document.querySelector('[role="dialog"]') || [...document.querySelectorAll('textarea')].some(t => t.value.trim());

/** 저장돼 있던 옛 화면이 열렸거나 오래 열어 둔 화면으로 돌아왔을 때, 새 버전이 나와 있으면 저절로 새로 고친다 */
export function FreshPage({ build = BUILD, reload = () => location.reload(), path: given }: { build?: string; reload?: () => void; path?: string }) {
  const at = usePathname(), path = given ?? at, now = useRef({ path, reload });
  useEffect(() => { now.current = { path, reload }; });
  useEffect(() => {
    if (!build) return;   // 내 컴퓨터에서 만든 화면
    const check = async (back: boolean) => {
      try {
        const r = await fetch(`${BASE}/version.json?t=${Date.now()}`, { cache: 'no-store' });
        const latest = r.ok ? (await r.json() as { build?: string }).build : undefined;
        if (!latest || latest === build || busy() || (back && /^\/(ask|admin)\/?$/.test(now.current.path))) return;   // AI 답과 관리자 로그인은 새로 고치면 사라진다
        if (sessionStorage.getItem(TRIED) === latest) return;
        sessionStorage.setItem(TRIED, latest); now.current.reload();
      } catch { /* 연결이 끊겼으면 보던 화면 그대로 */ }
    };
    let left = Date.now(); check(false);
    const seen = () => { if (document.visibilityState === 'hidden') left = Date.now(); else if (Date.now() - left >= AWAY) check(true); };
    document.addEventListener('visibilitychange', seen); return () => document.removeEventListener('visibilitychange', seen);
  }, [build]);
  return null;
}
