import { describe, it, expect } from 'vitest';
import { feedLinks, matchLinks } from '../../collector/sources/news-links';
import { withLinks } from '@/lib/news-links';

const rss = (items: string) => `<?xml version="1.0"?><rss version="2.0"><channel>${items}</channel></rss>`;
const n = (title: string, url: string) => ({ title, url, source: '뉴시스', published: '2026-12-22T00:00:00Z' });

describe('뉴스 링크를 언론사 주소로 (언론사 공식 RSS)', () => {
  const links = feedLinks(rss(`<item><title><![CDATA[오픈AI, 내년 상반기 상장 추진…'몸값 1조달러' IPO 험로 예고]]></title><link>https://www.newsis.com/view/NISX1</link></item>
    <item><title>A &amp;amp; B 상장</title><link>https://e.kr/x?n=1&amp;m=2</link></item><item><title>나쁜 주소 기사 제목</title><link>javascript:alert(1)</link></item>`));
  it('reads titles and web addresses, and refuses anything that is not a web address', () => {
    expect([...links.values()]).toEqual(['https://www.newsis.com/view/NISX1', 'https://e.kr/x?n=1&m=2']);
  });
  it('matches by the whole title ignoring marks and spaces, keeps known links, drops ones no longer shown', () => {
    const items = [n('오픈AI, 내년 상반기 상장 추진... "몸값 1조달러" IPO 험로 예고', 'g1'), n('오픈AI, 내년 상반기 상장', 'g2'), n('옛 기사', 'g3')];
    expect(matchLinks({ g3: 'https://x.kr/3', gone: 'https://x.kr/9' }, items, links)).toEqual({ g1: 'https://www.newsis.com/view/NISX1', g3: 'https://x.kr/3' });
  });
  it('the site uses the publisher address when known, the original one otherwise', () => {
    expect(withLinks([n('A', 'g1'), n('B', 'g2')], { g1: 'https://www.newsis.com/view/1' }).map(x => x.url)).toEqual(['https://www.newsis.com/view/1', 'g2']);
  });
});
