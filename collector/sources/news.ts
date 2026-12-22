import * as cheerio from 'cheerio';
import { fetchText } from '../http';

import type { NewsItem } from '../../src/lib/types';
export type { NewsItem };

/** IPO와 관련된 제목만 남긴다 (검색어 '수요예측'에 항공·전력 수요 기사도 걸린다) */
/** 블로그는 빼고 언론 기사만 */
const BLOG = /blog|블로그|티스토리|tistory|브런치|brunch|카페/i;
const RELEVANT = /공모|IPO|상장|청약|스팩|예비심사|수요예측\s*(결과|경쟁률)/i;

/**
 * 주요 언론사만 남긴다 (사용자 요청: 작은 언론사 제외). 종합·경제지, 통신사, 방송, 자본시장 전문지.
 * 목록 밖 언론사는 버린다. 필요하면 여기에 추가.
 */
export const MAJOR_OUTLETS = new Set([
  '연합뉴스', '연합인포맥스', '뉴스1', '뉴시스',
  '한국경제', '한경', '매일경제', '서울경제', '머니투데이', '이데일리', '아시아경제', '헤럴드경제', '파이낸셜뉴스',
  '조선비즈', '중앙일보', '조선일보', '동아일보', '한겨레', '경향신문', '한국일보', '국민일보', '서울신문', '세계일보', '문화일보',
  '머니S', '이투데이', '아주경제', '뉴스핌', '비즈니스포스트', '비즈워치', '디지털타임스', '전자신문', '블로터', '데일리안', '더팩트', '노컷뉴스',
  '인베스트조선', '더벨', '딜사이트', '마켓인',
  'SBS Biz', '한국경제TV', '머니투데이방송', 'MTN', '매일경제TV', 'KBS', 'MBC', 'SBS', 'YTN', 'JTBC', '연합뉴스TV',
]);

export { sameStory } from '../../src/lib/same-story';
import { sameStory } from '../../src/lib/same-story';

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
    if (!source || !MAJOR_OUTLETS.has(source)) continue;
    seen.add(title);
    out.push({ title, source, url, published: new Date(t).toISOString() });
  }
  out.sort((a, b) => b.published.localeCompare(a.published));
  const kept: NewsItem[] = [];
  for (const x of out) if (!kept.some(k => sameStory(k.title, x.title))) kept.push(x);
  return kept;
}

const QUERY = '공모주 OR 상장예비심사 OR 수요예측 OR IPO 상장 when:7d';

export async function fetchNews(limit = 80): Promise<NewsItem[]> {
  const q = new URLSearchParams({ q: QUERY, hl: 'ko', gl: 'KR', ceid: 'KR:ko' });
  const xml = await fetchText(`https://news.google.com/rss/search?${q}`, { retries: 3, init: { headers: { 'User-Agent': 'Mozilla/5.0' } } });
  return parseNewsRss(xml).slice(0, limit);
}

/** 금융위·금감원·거래소 발표 중 IPO·상장에 닿는 것 */
export { isPolicyNews } from '../../src/lib/policy-filter';
import { isPolicyNews } from '../../src/lib/policy-filter';

/** 검색 하나가 최대 100건이라 여러 갈래로 나눠 찾는다 (기관별, 제도 주제별) */
export const POLICY_QUERIES = [
  '(금융위원회 OR 금융위) (IPO OR 공모주 OR 상장 OR 증권신고서) when:365d',
  '(금융감독원 OR 금감원) (IPO OR 공모주 OR 증권신고서 OR 주관사) when:365d',
  '(한국거래소 OR 거래소 OR 코스닥시장본부) (상장 심사 OR 상장 요건 OR 상장폐지 OR 기술특례) when:365d',
  '(공모주 OR IPO) (제도 OR 개편 OR 개선 OR 규제 OR 가이드라인) when:365d',
  '(수요예측 OR 의무보유확약 OR 코너스톤 OR 공모가) (제도 OR 개편 OR 개선 OR 도입) when:365d',
  '(중복상장 OR 분할상장 OR 기술특례상장 OR 상장폐지) (규제 OR 요건 OR 개정 OR 방안) when:365d',
  '(자본시장법 OR 금융투자협회 OR 금투협) (IPO OR 공모주 OR 상장 OR 주관사) when:365d',
];

export async function fetchPolicyNews(limit = 300): Promise<NewsItem[]> {
  const all: NewsItem[] = [];
  let ok = 0;
  for (const query of POLICY_QUERIES) {
    const q = new URLSearchParams({ q: query, hl: 'ko', gl: 'KR', ceid: 'KR:ko' });
    try {
      const xml = await fetchText(`https://news.google.com/rss/search?${q}`, { retries: 3, init: { headers: { 'User-Agent': 'Mozilla/5.0' } } });
      all.push(...parseNewsRss(xml, isPolicyNews)); ok++;
    } catch { /* 한 갈래가 실패해도 나머지는 쓴다 */ }
  }
  if (!ok) throw new Error('정책 뉴스 검색이 모두 실패했습니다');
  const by = new Map<string, NewsItem>();
  for (const x of all) if (![...by.values()].some(k => k.url === x.url || sameStory(k.title, x.title))) by.set(x.url, x);
  return [...by.values()].sort((a, b) => b.published.localeCompare(a.published)).slice(0, limit);
}

/** 지난 기사에 새 기사를 더한다 (같은 주소는 한 번, 최신순, 최대 max건) */
export function mergeNewsHistory(prev: NewsItem[], fresh: NewsItem[], max = 300): NewsItem[] {
  const by = new Map<string, NewsItem>();
  for (const x of [...prev, ...fresh]) by.set(x.url, x);
  return [...by.values()].sort((a, b) => b.published.localeCompare(a.published)).slice(0, max);
}

/** 회사 이름이 제목에 들어간 기사만. (주)·주식회사·띄어쓰기는 무시 */
export function aboutCompany(name: string): (title: string) => boolean {
  const n = name.replace(/\(주\)|㈜|주식회사/g, '').replace(/\s/g, '');
  return title => n.length > 0 && title.replace(/\s/g, '').includes(n);
}

/** 회사 한 곳의 최근 180일 기사 (주요 언론사, 중복 제외) */
export async function fetchCompanyNews(name: string, limit = 6): Promise<NewsItem[]> {
  const clean = name.replace(/\(주\)|㈜|주식회사/g, '').trim();
  const q = new URLSearchParams({ q: `"${clean}" when:180d`, hl: 'ko', gl: 'KR', ceid: 'KR:ko' });
  const xml = await fetchText(`https://news.google.com/rss/search?${q}`, { retries: 2, minIntervalMs: 1500, init: { headers: { 'User-Agent': 'Mozilla/5.0' } } });
  return parseNewsRss(xml, aboutCompany(clean)).slice(0, limit);
}
