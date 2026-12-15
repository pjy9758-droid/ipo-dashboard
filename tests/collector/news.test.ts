import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseNewsRss } from '../../collector/sources/news';

const xml = readFileSync('tests/fixtures/news/google-2026-12-15.xml', 'utf-8');

describe('parseNewsRss', () => {
  const items = parseNewsRss(xml);
  it('reads title without the outlet suffix, outlet, link and time', () =>
    expect(items.find(x => x.title.startsWith('[IPO챗]'))).toEqual({
      title: '[IPO챗] 연말 IPO 한파 속 내주 제논 등 4개사 공모주 청약', source: '연합뉴스',
      url: expect.stringMatching(/^https:\/\/news\.google\.com\/rss\/articles\//), published: '2026-12-09T06:33:00.000Z' }));
  it('drops headlines that are not about IPOs', () =>
    expect(items.some(x => x.title.includes('항공수요'))).toBe(false));
  it('drops blog posts (news outlets only)', () =>
    expect(items.some(x => /blog|블로그|티스토리|브런치/i.test(x.source ?? ''))).toBe(false));
  it('newest first, no duplicate titles', () => {
    expect([...items].sort((a, b) => b.published.localeCompare(a.published))).toEqual(items);
    expect(new Set(items.map(x => x.title)).size).toBe(items.length);
  });
  it('not RSS → layout changed', () => expect(() => parseNewsRss('<html>blocked</html>')).toThrow('news layout changed'));
});
