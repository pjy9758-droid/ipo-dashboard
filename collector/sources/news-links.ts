/** 구글 뉴스 검색이 주는 중간 주소는 안 열릴 때가 있어, 언론사 공식 RSS에서 제목이 같은 기사를 찾아 그 주소로 잇는다 */
import * as cheerio from 'cheerio';
import type { NewsItem } from '../../src/lib/types';

export const FEEDS = [
  ...['economy', 'bank', 'industry', 'international'].map(x => `https://www.newsis.com/RSS/${x}.xml`),
  ...['economy', 'market', 'industry', 'international'].map(x => `https://www.yna.co.kr/rss/${x}.xml`),
  ...['finance', 'economy', 'it', 'all-news'].map(x => `https://www.hankyung.com/feed/${x}`),
  'http://rss.edaily.co.kr/stock_news.xml', 'http://rss.edaily.co.kr/edaily_news.xml', 'https://rss.mt.co.kr/mt_news.xml',
  'https://rss.etoday.co.kr/eto/finance_news.xml', 'https://rss.etoday.co.kr/eto/etoday_news_all.xml',
  'https://www.sedaily.com/rss/finance', 'https://www.sedaily.com/rss/newsall', 'https://rss.etnews.com/Section901.xml', 'https://rss.etnews.com/Section902.xml',
  'https://news.einfomax.co.kr/rss/allArticle.xml', 'https://www.bloter.net/rss/allArticle.xml',
  ...[103, 105].map(x => `https://rss.newspim.com/news/category/${x}`), 'https://www.asiae.co.kr/rss/stock.htm', 'https://www.fnnews.com/rss/r20/fn_realnews_stock.xml',
  'https://rss.donga.com/economy.xml', 'https://www.khan.co.kr/rss/rssdata/economy_news.xml', 'https://www.chosun.com/arc/outboundfeeds/rss/category/economy/?outputType=xml',
];

const key = (t: string) => t.replace(/&(amp|quot|lt|gt|#0?39|apos);/g, '').toLowerCase().replace(/[^0-9a-z가-힣]/g, '');

/** RSS 하나에서 제목 → 기사 주소 */
export function feedLinks(xml: string): Map<string, string> {
  const $ = cheerio.load(xml, { xml: true }), out = new Map<string, string>();
  for (const it of $('item').toArray()) {
    const k = key($(it).children('title').text()), u = $(it).children('link').text().trim();
    if (k.length >= 3 && /^https?:\/\/[^\s"<>]+$/.test(u)) out.set(k, u);
  }
  return out;
}

/** 이미 아는 주소는 두고, 제목이 같은 기사만 잇는다. 화면에서 빠진 기사는 지운다 */
export function matchLinks(prev: Record<string, string>, items: NewsItem[], feed: Map<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const x of items) { const u = prev[x.url] ?? feed.get(key(x.title)); if (u) out[x.url] = u; }
  return out;
}
