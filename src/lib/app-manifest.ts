import type { MetadataRoute } from 'next';

/** 홈 화면에 추가했을 때의 이름과 아이콘. 주소는 설정 파일 자리 기준이라 하위 경로에서도 맞는다 */
export const baseManifest = (): MetadataRoute.Manifest => ({
  name: 'ipoipoipo', short_name: 'ipoipoipo', description: '국내 IPO 정보, 청약 일정과 경쟁률', lang: 'ko',
  id: './', start_url: './', scope: './', display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff',
  icons: [
    { src: 'app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'app-mask-334.png', sizes: '334x334', type: 'image/png', purpose: 'maskable' },
  ],
});

/** 안드로이드용. 앱을 켜면 브라우저가 name과 큰 아이콘으로 시작 화면을 꼭 한 번 띄우는데(끌 수 없다), 그것을 흰 빈 화면으로 만들어
    로고 애니메이션(app-intro.ts)이 바로 이어지게 한다 (사용자 결정, 2026-12-27).
    삼성 인터넷은 이 큰 아이콘을 무시하고 빨간 아이콘을 띄운다. 어느 칸의 그림을 쓰는지 가리는 시험 페이지: public/icon-test/
    name은 보이지 않는 글자(진짜 빈칸이면 short_name이 대신 뜬다), 아이콘 밑 이름은 short_name.
    334는 두 기준 사이의 값: 크롬의 홈 아이콘 83dp는 4배 폰에서 332px, 시작 화면 128dp는 2.625배 폰에서 336px.
    PC에서는 name과 큰 아이콘이 앱 이름과 그림이 되므로 이 파일을 쓰지 않는다 */
export const androidManifest = (): MetadataRoute.Manifest => ({
  ...baseManifest(), name: '\u200b',
  icons: [
    { src: 'app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'app-334.png', sizes: '334x334', type: 'image/png', purpose: 'any' },
    { src: 'app-mask-334.png', sizes: '334x334', type: 'image/png', purpose: 'maskable' },
    { src: 'app-blank-1024.png', sizes: '1024x1024', type: 'image/png', purpose: 'any' },
    { src: 'app-blank-1024.png', sizes: '1024x1024', type: 'image/png', purpose: 'maskable' },
  ],
});

/** 삼성 인터넷용. 홈 아이콘은 maskable을 쓰는 것을 실제 갤럭시에서 확인했다 (2026-12-27, public/icon-test/). 시작 화면이 any를 쓴다면 빈 화면이 되도록 any는 모두 비운다 */
export const samsungManifest = (): MetadataRoute.Manifest => ({
  ...androidManifest(),
  icons: [
    ...([192, 512, 1024].map(n => ({ src: `app-blank-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' as const }))),
    ...([192, 334].map(n => ({ src: `app-mask-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'maskable' as const }))),
    { src: 'app-blank-1024.png', sizes: '1024x1024', type: 'image/png', purpose: 'maskable' },
  ],
});

/** 안드로이드면 설정 파일을 바꿔 끼운다. 설치 창이 뜨기 전, 본문보다 먼저 돈다 */
export const ANDROID_MANIFEST_SCRIPT = "if(/Android/.test(navigator.userAgent)){var m=document.querySelector('link[rel=manifest]');if(m)m.href=m.href.replace('manifest.webmanifest',/SamsungBrowser/.test(navigator.userAgent)?'manifest-samsung.webmanifest':'manifest-android.webmanifest')}";
