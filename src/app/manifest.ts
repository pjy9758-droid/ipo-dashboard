import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';
/** 홈 화면에 추가했을 때의 이름과 아이콘. name은 안드로이드 시작 화면 아래에 뜨는 글씨(브라우저가 한 색으로 그린다), short_name은 아이콘 밑 이름.
    maskable이 둘인 까닭: 브라우저가 홈 아이콘에는 작은 쪽(빨간 ipo), 시작 화면에는 큰 쪽(색 로고)을 고른다.
    334는 두 기준 사이의 값: 크롬의 아이콘 83dp는 4배 폰에서 332px, 시작 화면 128dp는 2.625배 폰에서 336px 주소는 이 파일 자리 기준이라 하위 경로에서도 맞는다 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '국내 IPO 정보', short_name: 'ipoipoipo', description: '국내 IPO 정보, 청약 일정과 경쟁률', lang: 'ko',
    id: './', start_url: './', scope: './', display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff',
    icons: [
      { src: 'app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'app-mask-334.png', sizes: '334x334', type: 'image/png', purpose: 'maskable' },
      { src: 'app-start-1024.png', sizes: '1024x1024', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
