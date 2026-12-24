import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';
/** 홈 화면에 추가했을 때의 이름과 아이콘. 주소는 이 파일 자리 기준이라 하위 경로에서도 맞는다 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ipoipoipo', short_name: 'ipoipoipo', description: '국내 IPO 정보, 청약 일정과 경쟁률', lang: 'ko',
    id: './', start_url: './', scope: './', display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff',
    icons: [
      { src: 'app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'app-mask-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
