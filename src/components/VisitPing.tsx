'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { chatEndpoint } from '@/lib/chat-endpoint';
import { todayKst } from '@/lib/dates';
import { cameFrom, MARKS } from '@/lib/came-from';

/** 밖에서 들어온 때에만 그 경로의 이름. 새로 고침과 같은 탭에서 다시 연 화면은 세지 않는다 */
function entry(host: string): string | undefined {
  const from = cameFrom({ referrer: document.referrer, search: location.search, ua: navigator.userAgent, host });
  const q = new URLSearchParams(location.search), marked = MARKS.some(k => q.has(k));
  if (marked) { MARKS.forEach(k => q.delete(k)); history.replaceState(history.state, '', `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`); }   // 주소를 그대로 퍼 가도 이름표가 따라가지 않게
  let again = false; try { again = sessionStorage.getItem('came') === '1'; sessionStorage.setItem('came', '1'); } catch { /* 저장소를 막아 둔 브라우저 */ }
  const nav = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (again && !marked && (!document.referrer || (nav && nav.type !== 'navigate'))) return undefined;
  return from;
}

/** 화면을 열 때마다 한 건씩 센다. 보내는 것은 어느 화면인지, PC인지 휴대폰인지, 오늘 처음인지, 어느 경로로 들어왔는지(네이버 검색 같은 이름만)뿐이고, 관리자 화면과 시험용 주소는 세지 않는다 */
export function VisitPing({ host = 'ipoipoipo.com' }: { host?: string }) {
  const path = usePathname(), entered = useRef(false);
  useEffect(() => {
    if (location.hostname.replace(/^www\./, '') !== host || /^\/admin\/?$/.test(path) || navigator.webdriver) return;   // 프로그램이 모는 브라우저(저희가 화면을 확인할 때)는 세지 않는다
    let first = false;
    try { const d = todayKst(); first = localStorage.getItem('visit-day') !== d; if (first) localStorage.setItem('visit-day', d); } catch { /* 저장소를 막아 둔 브라우저는 조회만 센다 */ }
    const page = path.startsWith('/company/') ? '/company/' : path.endsWith('/') ? path : `${path}/`;   // 회사 상세는 하나로 묶는다
    const device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
    const from = entered.current ? undefined : entry(host); entered.current = true;   // 화면을 연 첫 순간에만
    chatEndpoint().then(async u => { if (u) await fetch(`${u}/visit`, { method: 'POST', body: JSON.stringify({ first, path: page, device, from }), keepalive: true }); }).catch(() => {});
  }, [path, host]);
  // 홈 화면에 추가한 기기: 브라우저가 추가됐다고 알려 줄 때, 알려 주지 않는 곳(아이폰 등)은 홈 화면에서 처음 열 때 한 번만
  useEffect(() => {
    if (location.hostname.replace(/^www\./, '') !== host || navigator.webdriver) return;
    const added = async () => {
      try {
        if (localStorage.getItem('installed')) return;
        localStorage.setItem('installed', '1');
      } catch { return; }   // 저장소를 막아 둔 브라우저는 겹쳐 셀 수 있어 세지 않는다
      const ua = navigator.userAgent, install = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop';
      try { const u = await chatEndpoint(); if (!u || !(await fetch(`${u}/visit`, { method: 'POST', body: JSON.stringify({ install }), keepalive: true })).ok) throw new Error(); }
      catch { localStorage.removeItem('installed'); }   // 못 보냈으면 다음에 다시
    };
    if (window.matchMedia?.('(display-mode: standalone)').matches) added();
    window.addEventListener('appinstalled', added);
    return () => window.removeEventListener('appinstalled', added);
  }, [host]);
  return null;
}
