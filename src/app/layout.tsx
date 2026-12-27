import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './globals.css';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/SiteFooter';
import { FreshPage } from '@/components/FreshPage';
import { CursorHint } from '@/components/CursorHint';
import { VisitPing } from '@/components/VisitPing';
import { loadMeta } from '@/lib/data';
import { INTRO_SCRIPT } from '@/lib/app-intro';
import { START_IMAGES } from '@/lib/start-images';

const DESC = '국내 IPO 한눈에 — 예비심사부터 공모 일정, 수요예측·청약 경쟁률, 상장 후 수익률, 주관사 순위까지';
const SHARE_DESC = '공모 일정부터 IPO 분석까지';   // 카톡 등 공유 카드 아래 한 줄
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** 주소를 공유하면 보이는 미리보기 (카카오톡·문자·SNS): 로고 이미지와 설명 */
export const metadata = {
  metadataBase: new URL('https://ipoipoipo.com'),
  // 네이버 서치어드바이저 소유 확인. 지우면 등록이 풀린다
  verification: { other: { 'naver-site-verification': '28026b48313bc380347c1205d6b65c4ca476dbd0' } },
  title: 'ipoipoipo',
  appleWebApp: { title: 'ipoipoipo', startupImage: START_IMAGES.map(({ w, h, dpr }) => ({ url: `${BASE}/start/${w * dpr}x${h * dpr}.png`, media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)` })) },
  other: { 'apple-mobile-web-app-capable': 'yes' },   // 아이폰이 시작 화면 그림을 쓰는 조건
  description: DESC,
  openGraph: {
    type: 'website', siteName: 'ipoipoipo', locale: 'ko_KR',   // og:url은 비워 둔다: 공유한 페이지 주소 그대로 열리게
    title: 'ipoipoipo · 국내 IPO 대시보드', description: SHARE_DESC,
    images: [{ url: `${BASE}/og.png?v=3`, width: 1200, height: 630, alt: 'ipoipoipo 국내 IPO 대시보드' }],
  },
  twitter: { card: 'summary_large_image', title: 'ipoipoipo · 국내 IPO 대시보드', description: SHARE_DESC, images: [`${BASE}/og.png?v=3`] },
};

/** Cloudflare 웹 애널리틱스 (관리자 페이지 방문자 통계). 빌드 때 토큰이 있을 때만 붙는다 */
const BEACON = process.env.NEXT_PUBLIC_CF_BEACON;

/** 홈 화면 추가 창은 화면이 준비되기 전에 올 수 있어 먼저 받아 둔다 (바닥글의 휴대폰에 앱처럼 설치하기 버튼이 쓴다) */
const INSTALL = "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__install=e})";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: INSTALL }} />
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
        <div className="appIntro" aria-hidden="true"><span>{[...'ipoipoipo'].map((c, i) => <i key={i} data-red={i >= 3 && i < 6 ? '' : undefined} style={{ animationDelay: `${120 + i * 45}ms` }}>{c}</i>)}</span></div>
        {children}<SiteFooter updatedAt={loadMeta().updatedAt} /><VisitPing /><FreshPage /><CursorHint />
        {BEACON && <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: BEACON })} />}
      </body>
    </html>
  );
}
