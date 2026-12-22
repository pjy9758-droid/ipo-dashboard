import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/seo';

export const dynamic = 'force-static';
/** 검색엔진은 모두 받아들이고 페이지 목록의 자리를 알린다. 관리자 화면은 페이지 안에서 검색 제외로 막혀 있다 */
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE}/sitemap.xml` }; }
