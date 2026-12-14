import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export',
  basePath: '/ipo-dashboard',
  images: { unoptimized: true },
  trailingSlash: true,
};
export default config;
