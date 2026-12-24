import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { companyMeta, pageMeta, PAGES, sitemapEntries, yearMeta } from '@/lib/seo';
import robots from '@/app/robots';
import { rec } from '../helpers/record';

const done = rec({ id: '00108612-20230906', name: 'DS단석', market: 'KOSPI', dates: { preReviewFiled: '2023-06-01', subscriptionStart: '2023-12-14', subscriptionEnd: '2023-12-15', listing: '2023-12-22' },
  offer: { finalPrice: 100000, amountKrw: 122_000_000_000, underwriters: [] }, results: { institutionalCompetition: 984.1 } });

describe('검색 결과에 보일 제목과 설명', () => {
  it('a company page says its name with what people search for, and its own numbers', () => {
    const m = companyMeta(done);
    expect(m.title).toBe('DS단석 공모주 공모가, 수요예측, 상장일 | ipoipoipo');
    expect(m.description).toContain('DS단석'); expect(m.description).toContain('공모가 100,000원'); expect(m.description).toContain('기관경쟁률 984.1:1'); expect(m.description).toContain('상장일 2023.12.22');
    expect(m.description).not.toMatch(/undefined|NaN|·/);
    expect(m.alternates.canonical).toBe('/company/00108612-20230906/');
    expect(m.openGraph.title).toBe(m.title); expect(m.openGraph.images[0].url).toContain('/og.png');
  });
  it('a company still under review promises only what is there, and a repeated name gets its year', () => {
    const m = companyMeta(rec({ id: 'x', name: '심사사', dates: { preReviewFiled: '2026-11-02' } }), true);
    expect(m.title).toBe('심사사 상장예비심사 (2026년 청구) | ipoipoipo');
    expect(m.description).toContain('2026.11.02 상장예비심사 청구'); expect(m.description).not.toContain('공모가');
  });
  it('every public page has its own title and description, used by the page file', () => {
    expect(new Set(PAGES.map(p => p.title)).size).toBe(PAGES.length); expect(new Set(PAGES.map(p => p.description)).size).toBe(PAGES.length);
    for (const p of PAGES) {
      const f = `src/app${p.path}page.tsx`; expect(existsSync(f), f).toBe(true); expect(readFileSync(f, 'utf-8'), f).toContain(`pageMeta('${p.path}')`);
      expect(p.description.length, p.path).toBeGreaterThan(30); expect(p.description.length, p.path).toBeLessThan(120);
    }
    expect(pageMeta('/listings/').alternates.canonical).toBe('/listings/');
  });
  it('the main pages carry the word people search for', () => {
    for (const p of ['/', '/calendar/', '/guide/', '/listings/', '/stats/', '/stats/after/']) expect(PAGES.find(x => x.path === p)!.title, p).toContain('공모주');
    // 스팩합병은 공모가 없어 공모주라고 적지 않는다
    expect(companyMeta(rec({ id: 'm', name: '합병사', listingType: 'spac_merger', dates: { registrationFiled: '2026-11-02' } } as never)).title).not.toContain('공모주');
  });
  it('the sitemap lists every page and company but not the admin page', () => {
    const urls = sitemapEntries([done], '2026-12-22').map(x => x.url);
    expect(urls).toContain('https://ipoipoipo.com/'); expect(urls).toContain('https://ipoipoipo.com/company/00108612-20230906/');
    expect(urls).toContain('https://ipoipoipo.com/listings/2023/');   // 지난 연도 목록
    expect(urls).toHaveLength(PAGES.length + 2); expect(urls.join()).not.toContain('admin');
  });
});

describe('알맹이가 없는 페이지와 화면용 파일', () => {
  const empty = rec({ id: 'e', name: '빈곳', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2017-01-01', reviewResult: '2017-03-01' } } as never);
  it('a company page with almost nothing on it is left out of search and the sitemap, but its links are followed', () => {
    expect(companyMeta(empty).robots).toEqual({ index: false, follow: true }); expect(companyMeta(done).robots).toBeUndefined();
    expect(sitemapEntries([done, empty], '2026-12-22').map(x => x.url).join()).not.toContain('/company/e/');
  });
  it('robots keeps crawlers off the files that only draw the screen, never off pages', () => {
    const r = robots().rules as { allow: string; disallow: string[] };
    expect(r.allow).toBe('/'); expect(r.disallow).toEqual(expect.arrayContaining(['/*index.txt$', '/*__next', '/search-index.json', '/chat-data.json']));
    expect(r.disallow.join()).not.toMatch(/company|_next\/static/);
  });
  it('each past year has its own title', () => { expect(yearMeta(2025, 120).title).toBe('2025년 공모주 상장기업 120곳, 공모가와 수익률 | ipoipoipo'); expect(yearMeta(2025, 120).alternates.canonical).toBe('/listings/2025/'); });
});

describe('검색엔진 소유 확인', () => {
  it('every page carries the Naver ownership tag (removing it cancels the registration)', () => {
    expect(readFileSync('src/app/layout.tsx', 'utf-8')).toContain("'naver-site-verification': '28026b48313bc380347c1205d6b65c4ca476dbd0'");
  });
});

describe('메인 공유 미리보기 문구', () => {
  it('says who made it, short enough not to be cut in KakaoTalk; search results and other pages stay as they are', () => {
    const m = pageMeta('/'), t = '증권사 실무자가 만든 국내 IPO 정보, 청약 일정과 경쟁률';
    expect(m.openGraph.description).toBe(t); expect(m.twitter.description).toBe(t); expect(t.length).toBeLessThanOrEqual(35);
    expect(m.description).not.toContain('실무자'); const c = pageMeta('/calendar/'); expect(c.openGraph.description).toBe(c.description);
  });
});
