import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/seo';

export const dynamic = 'force-static';
/** 검색엔진은 모두 받아들이고 페이지 목록의 자리를 알린다. 화면을 그리는 데만 쓰는 파일은 읽을 필요가 없어 막는다.
 *  관리자 화면과 알맹이 없는 회사 페이지는 페이지 안에서 검색 제외로 막혀 있다 (여기서 막으면 그 표시를 읽지 못한다) */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/*index.txt$', '/*__next', '/search-index.json', '/chat-data.json', '/risk-text/'] }, sitemap: `${SITE}/sitemap.xml` };
}
