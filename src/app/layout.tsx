import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/SiteFooter';
import { ShibaWalker } from '@/components/ShibaWalker';
import { loadMeta } from '@/lib/data';

export const metadata = { title: 'IPO 현황', description: '국내 IPO 현황 대시보드' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}<SiteFooter updatedAt={loadMeta().updatedAt} /><ShibaWalker /></body>
    </html>
  );
}
