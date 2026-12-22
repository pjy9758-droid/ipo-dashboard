'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { chatEndpoint } from '@/lib/chat-endpoint';
import { todayKst } from '@/lib/dates';

/** 화면을 열 때마다 한 건씩 센다. 보내는 것은 어느 화면인지, PC인지 휴대폰인지, 오늘 처음인지뿐이고, 관리자 화면과 시험용 주소는 세지 않는다 */
export function VisitPing({ host = 'ipoipoipo.com' }: { host?: string }) {
  const path = usePathname();
  useEffect(() => {
    if (location.hostname.replace(/^www\./, '') !== host || /^\/admin\/?$/.test(path)) return;
    let first = false;
    try { const d = todayKst(); first = localStorage.getItem('visit-day') !== d; if (first) localStorage.setItem('visit-day', d); } catch { /* 저장소를 막아 둔 브라우저는 조회만 센다 */ }
    const page = path.startsWith('/company/') ? '/company/' : path.endsWith('/') ? path : `${path}/`;   // 회사 상세는 하나로 묶는다
    const device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
    chatEndpoint().then(async u => { if (u) await fetch(`${u}/visit`, { method: 'POST', body: JSON.stringify({ first, path: page, device }), keepalive: true }); }).catch(() => {});
  }, [path, host]);
  return null;
}
