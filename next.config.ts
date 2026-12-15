import type { NextConfig } from 'next';

// GitHub Pages 기본 주소(…github.io/ipo-dashboard)는 하위 경로가 필요하고, 개인 도메인을 달면 빈 값이어야 한다.
// 도메인 연결 뒤에는 워크플로에서 BASE_PATH='' 로 빌드한다.
const basePath = process.env.BASE_PATH ?? '/ipo-dashboard';

const config: NextConfig = {
  output: 'export',
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  images: { unoptimized: true },
  trailingSlash: true,
};
export default config;
