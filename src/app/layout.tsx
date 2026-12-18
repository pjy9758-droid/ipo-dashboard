import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/SiteFooter';
import { loadMeta, loadVisitCount } from '@/lib/data';

export const metadata = { title: 'ipoipoipo', description: '국내 IPO 대시보드 — 예비심사부터 상장까지' };

/** Cloudflare 웹 애널리틱스 (관리자 페이지 방문자 통계). 빌드 때 토큰이 있을 때만 붙는다 */
const BEACON = process.env.NEXT_PUBLIC_CF_BEACON;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        {children}<SiteFooter updatedAt={loadMeta().updatedAt} visits={loadVisitCount()} />
        {BEACON && <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: BEACON })} />}
      </body>
    </html>
  );
}
