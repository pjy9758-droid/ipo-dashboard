/** 뉴스 링크 채우기: 언론사 공식 RSS에서 찾은 기사 주소를 data/news-links.json 에 모은다 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { FEEDS, feedLinks, matchLinks } from './sources/news-links';
import type { NewsItem } from '../src/lib/types';

const FILE = 'data/news-links.json';
const read = <T>(f: string, or: T): T => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf-8')) as T : or);
const items = [...read<NewsItem[]>('data/news.json', []), ...read<NewsItem[]>('data/policy-news.json', []), ...Object.values(read<Record<string, NewsItem[]>>('data/company-news.json', {})).flat()];
const all = new Map<string, string>();
await Promise.all(FEEDS.map(async u => {
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const b = await r.arrayBuffer(), enc = /encoding=["']([\w-]+)/.exec(new TextDecoder('latin1').decode(b.slice(0, 200)))?.[1] ?? 'utf-8';
    for (const [k, v] of feedLinks(new TextDecoder(enc).decode(b))) all.set(k, v);
  } catch (e) { console.error(`rss skipped: ${u} ${(e as Error).message}`); }
}));
const prev = read<Record<string, string>>(FILE, {}), out = matchLinks(prev, items, all);
writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n');
console.log(`news links: ${Object.keys(out).length}/${new Set(items.map(x => x.url)).size} direct (before ${Object.keys(prev).length}, ${all.size} feed items)`);
