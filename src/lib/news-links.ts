import type { NewsItem } from './types';
/** 구글 뉴스 중간 주소 → 언론사 기사 주소. 모르는 것은 원래 주소 그대로 */
export const withLinks = (items: NewsItem[], links: Record<string, string>): NewsItem[] => items.map(x => (links[x.url] ? { ...x, url: links[x.url] } : x));
