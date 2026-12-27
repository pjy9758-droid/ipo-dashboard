import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';
/** 홈 화면에 추가했을 때의 이름과 아이콘. 주소는 이 파일 자리 기준이라 하위 경로에서도 맞는다.
    이 파일 하나만 쓴다: 브라우저마다 다른 설정으로 바꿔 끼우면 삼성 인터넷에서 설치 창이 뜨지 않을 수 있다.
    name은 폰이 앱을 켤 때 첫 화면 아래에 띄우는 글씨라, 보이지 않는 글자로 비운다 (진짜 빈칸이면 short_name이 대신 뜬다). 아이콘 밑 이름은 short_name.
    아이콘은 흰 바탕에 검은 ipo. 폰이 앱을 켤 때 이 그림을 첫 화면에 그대로 띄우므로, 흰 화면에 글씨만 보인다 (사용자 결정, 2026-12-27) */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '\u200b', short_name: 'ipoipoipo', description: '국내 IPO 정보, 청약 일정과 경쟁률', lang: 'ko',
    id: './', start_url: './', scope: './', display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff',
    icons: [
      { src: 'app-ipo-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'app-ipo-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'app-ipo-mask-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
