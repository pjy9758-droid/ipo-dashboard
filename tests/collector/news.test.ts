import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isPolicyNews, parseNewsRss } from '../../collector/sources/news';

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

describe('policy news filter', () => {
  it('keeps regulator headlines about IPO and listing', () => {
    expect(isPolicyNews('금융위, 사전수요예측·코너스톤투자자 13일 시행')).toBe(true);
    expect(isPolicyNews('금감원, 부실 증권신고서 정정요구 공개')).toBe(true);
    expect(isPolicyNews('거래소, 코스닥 상장폐지 요건 강화')).toBe(true);
  });
  it('drops regulator news unrelated to IPO, and IPO news without a regulator', () => {
    expect(isPolicyNews('금감원, 보험사 건전성 점검')).toBe(false);
    expect(isPolicyNews('엔키화이트햇 공모가 상단 확정')).toBe(false);
  });
});
