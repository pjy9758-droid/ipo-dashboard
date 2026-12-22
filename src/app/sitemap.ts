import type { MetadataRoute } from 'next';
import { loadMeta, loadRecords } from '@/lib/data';
import { sitemapEntries } from '@/lib/seo';
import { toKstDate } from '@/lib/dates';

export const dynamic = 'force-static';
/** 검색엔진용 페이지 목록 (/sitemap.xml) */
export default function sitemap(): MetadataRoute.Sitemap { return sitemapEntries(loadRecords(), toKstDate(loadMeta().updatedAt)); }
