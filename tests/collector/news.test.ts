import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isPolicyNews, parseNewsRss, aboutCompany } from '../../collector/sources/news';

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
    expect(isPolicyNews('금감원, 증권신고서 심사 기준 강화')).toBe(true);
    expect(isPolicyNews('거래소, 코스닥 상장폐지 요건 강화')).toBe(true);
  });
  it('drops regulator news unrelated to IPO, and IPO news without a regulator', () => {
    expect(isPolicyNews('금감원, 보험사 건전성 점검')).toBe(false);
    expect(isPolicyNews('엔키화이트햇 공모가 상단 확정')).toBe(false);
  });
});

describe('policy news: IPO only, not coin or ETF listings', () => {
  it('drops crypto exchange and ETF listing stories', () => {
    for (const t of ['한국거래소, 코스피·회사채·AI광통신·커버드콜 ETF 4종 상장', '코인거래소 20% 지분 제한에 \'부당 상장\' 우려',
      '거래소 지분 20% 제한의 역설…"부당 상장 유인 커지고 독과점 고착화"', '"거래소 지분 20% 제한, 상장 개입 유인 키울 수도"',
      '이미 상장된 코인도 보고서 내야…거래소에 닥친 \'공시 숙제\'', '금감원 "상장 코인 상당수 문제…2단계 입법으로 걸러질 것"'])
      expect(isPolicyNews(t), t).toBe(false);
  });
  it('keeps rule changes and drops single-company stories and ceremonies', () => {
    expect(isPolicyNews("거래소, 파두 상장 전 '두 달 매출 1600만원' 자료 받았다")).toBe(false);
    expect(isPolicyNews('거래소, 기술특례 상장 심사 기준 손본다')).toBe(true);
    expect(isPolicyNews('금융위, 공모주 의무보유확약 확대')).toBe(true);
    expect(isPolicyNews('한국거래소,미라셀(주) 코넥스시장 상장기념식 개최')).toBe(false);
  });
  it('drops stories that only mention listed companies', () =>
    expect(isPolicyNews('거래소 상장공시시스템 해킹… 상장사 직원 138명 정보 유출')).toBe(false));
});

describe('news cleanup', () => {
  const item = (title: string, source: string, h: number) =>
    `<item><title>${title} - ${source}</title><link>https://news.google.com/rss/articles/${h}</link><pubDate>Tue, 15 Dec 2026 0${h}:00:00 GMT</pubDate><source url="x">${source}</source></item>`;
  const rss = (...items: string[]) => `<rss version="2.0"><channel>${items.join('')}</channel></rss>`;
  it('keeps major outlets only', () => {
    const got = parseNewsRss(rss(item('올해 IPO 시장 결산', '연합뉴스', 1), item('공모주 청약 일정', '생생비즈플러스', 2), item('스팩 상장 늘어', '금융소비자뉴스', 3)));
    expect(got.map(x => x.source)).toEqual(['연합뉴스']);
  });
  it('drops near-duplicate stories, keeping the newest', () => {
    const got = parseNewsRss(rss(
      item('올해 美IPO 역대최대 342조원…SK하이닉스 ADR, 3대 IPO에 들어', '한국경제', 1),
      item('올해 美 IPO 역대최대 342조원…SK하이닉스 등 3곳이 80%', '연합뉴스', 2),
      item('[IPO] 피지티, 이달 상장..."글로벌 이차전지 공급망 선점"', '뉴스핌', 3),
      item('피지티, 이달 상장 "글로벌 이차전지 공급망 선점"', '이데일리', 4),
      item('케이뱅크 코스피 상장 첫날 강세', '매일경제', 5),
    ));
    expect(got.map(x => x.source)).toEqual(['매일경제', '이데일리', '연합뉴스']);
  });
});

describe('company news filter', () => {
  it('keeps headlines that name the company', () => {
    expect(aboutCompany('피지티')('[IPO] 피지티, 이달 상장')).toBe(true);
    expect(aboutCompany('피지티')('공모주 청약 일정 총정리')).toBe(false);
    expect(aboutCompany('(주)엠디에스코리아')('엠디에스코리아 수요예측 흥행')).toBe(true);
  });
});

import { mergeNewsHistory } from '../../collector/sources/news';
describe('정책 뉴스는 지난 기사를 쌓아 둔다', () => {
  const n = (url: string, d: string) => ({ title: `기사 ${url}`, url, source: '연합뉴스', published: `${d}T00:00:00.000Z` });
  it('keeps old items, adds new ones once, newest first, up to the cap', () => {
    const got = mergeNewsHistory([n('a', '2026-10-01'), n('b', '2026-11-01')], [n('b', '2026-11-01'), n('c', '2026-12-01')], 2);
    expect(got.map(x => x.url)).toEqual(['c', 'b']);
    expect(mergeNewsHistory([n('a', '2026-10-01')], [n('c', '2026-12-01')]).map(x => x.url)).toEqual(['c', 'a']);
  });
});
