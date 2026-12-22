import { describe, it, expect } from 'vitest';
import { cameFrom } from '@/lib/came-from';
const at = (referrer = '', search = '', ua = '') => cameFrom({ referrer, search, ua, host: 'ipoipoipo.com' });

describe('어느 경로로 들어왔는지', () => {
  it('names the places people come from', () => {
    for (const [r, n] of [['https://m.search.naver.com/search.naver?query=공모주', '네이버 검색'], ['https://cafe.naver.com/x/1', '네이버 카페'], ['https://m.blog.naver.com/a', '네이버 블로그'], ['https://www.google.co.kr/', '구글 검색'], ['android-app://com.google.android.googlequicksearchbox/', '구글 검색'], ['https://search.daum.net/search', '다음 검색'], ['https://l.instagram.com/?u=x', '인스타그램'], ['https://t.co/abc', 'X(트위터)'], ['https://www.linkedin.com/feed', '링크드인'], ['https://chatgpt.com/', '챗GPT'], ['https://www.some-site.co.kr/board/3?id=secret', 'some-site.co.kr']]) expect(at(r), r).toBe(n);
  });
  it('in-app browsers that hide the page they came from are told by the app', () => {
    expect(at('', '', 'Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile Safari/537.36 KAKAOTALK 25.1')).toBe('카카오톡'); expect(at('', '', 'NAVER(inapp; search; 2000; 12.9)')).toBe('네이버 앱');
  });
  it('a link marked with ?from= counts under that name, before anything else, without odd characters', () => {
    expect(at('https://cafe.naver.com/', '?from=단톡방')).toBe('링크: 단톡방'); expect(at('', '?utm_source=newsletter')).toBe('링크: newsletter'); expect(at('', '?from=<script>')).toBe('링크: script'); expect(at('', '?from=%3C%3E')).toBe('직접 또는 알 수 없음');
  });
  it('nothing to go by is 직접 또는 알 수 없음, and moving inside the site is not an entry', () => {
    expect(at()).toBe('직접 또는 알 수 없음'); expect(at('https://ipoipoipo.com/listings/')).toBeUndefined(); expect(at('https://www.ipoipoipo.com/')).toBeUndefined();
    expect(at('이상한 값')).toBe('직접 또는 알 수 없음');
  });
});
