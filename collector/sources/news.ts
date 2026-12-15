import * as cheerio from 'cheerio';
import { fetchText } from '../http';

import type { NewsItem } from '../../src/lib/types';
export type { NewsItem };

/** IPO와 관련된 제목만 남긴다 (검색어 '수요예측'에 항공·전력 수요 기사도 걸린다) */
/** 블로그는 빼고 언론 기사만 */
const BLOG = /blog|블로그|티스토리|tistory|브런치|brunch|카페/i;
const RELEVANT = /공모|IPO|상장|청약|스팩|예비심사|수요예측\s*(결과|경쟁률)/i;

/** Google 뉴스 RSS 검색 결과. 제목 끝의 " - 언론사"는 떼어 source로 */
export function parseNewsRss(xml: string, keep: (title: string) => boolean = t => RELEVANT.test(t)): NewsItem[] {
  if (!/<rss[\s>]/.test(xml)) throw new Error('news layout changed: not RSS');
  const $ = cheerio.load(xml, { xml: true });
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  for (const it of $('item').toArray()) {
    const source = $(it).find('source').text().trim() || undefined;
    let title = $(it).find('title').text().trim();
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3)).trim();
    const url = $(it).find('link').text().trim();
    const t = Date.parse($(it).find('pubDate').text());
    if (!title || !url || Number.isNaN(t) || !keep(title) || BLOG.test(source ?? '') || seen.has(title)) continue;
    seen.add(title);
    out.push({ title, source, url, published: new Date(t).toISOString() });
  }
  return out.sort((a, b) => b.published.localeCompare(a.published));
}

const QUERY = '공모주 OR 상장예비심사 OR 수요예측 OR IPO 상장 when:7d';

export async function fetchNews(limit = 30): Promise<NewsItem[]> {
  const q = new URLSearchParams({ q: QUERY, hl: 'ko', gl: 'KR', ceid: 'KR:ko' });
  const xml = await fetchText(`https://news.google.com/rss/search?${q}`, { retries: 3, init: { headers: { 'User-Agent': 'Mozilla/5.0' } } });
  return parseNewsRss(xml).slice(0, limit);
}

/** 금융위·금감원·거래소 발표 중 IPO·상장에 닿는 것 */
const REGULATOR = /금융위|금감원|금융당국|금융감독원|금융위원회|거래소/;
const POLICY_TOPIC = /IPO|공모|상장|증권신고서|수요예측|코너스톤|청약|주관사|기술특례/;
export function isPolicyNews(title: string): boolean {
  return REGULATOR.test(title) && POLICY_TOPIC.test(title);
}

const POLICY_QUERY = '(금융위원회 OR 금융감독원 OR 금감원 OR 거래소) (IPO OR 공모주 OR 상장 OR 증권신고서) when:30d';

export async function fetchPolicyNews(limit = 20): Promise<NewsItem[]> {
  const q = new URLSearchParams({ q: POLICY_QUERY, hl: 'ko', gl: 'KR', ceid: 'KR:ko' });
  const xml = await fetchText(`https://news.google.com/rss/search?${q}`, { retries: 3, init: { headers: { 'User-Agent': 'Mozilla/5.0' } } });
  return parseNewsRss(xml, isPolicyNews).slice(0, limit);
}
