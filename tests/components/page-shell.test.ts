import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// 메뉴를 옮겨 다녀도 제목 위치·크기가 같게: 모든 목록 페이지가 같은 틀을 쓴다
const PAGES = ['brokers', 'calendar', 'disclosures', 'holdings', 'league', 'listings', 'overhang', 'policy', 'queue', 'stats', 'weekly'];
describe('same page frame on every menu page', () => {
  for (const p of PAGES) {
    it(`${p}: width 1440, top 48px, title 40px`, () => {
      const css = readFileSync(`src/components/${p}.module.css`, 'utf-8');
      expect(css).toMatch(/^\.wrap \{ max-width: 1440px; margin: 0 auto; padding: 48px 48px /m);
      expect(css).toMatch(/^\.head h1 \{ font-size: 40px; line-height: 1\.32;/m);
    });
  }
  it('listings puts its view switch under the title, not above it', () => {
    const src = readFileSync('src/components/ListingsBoard.tsx', 'utf-8');
    expect(src.indexOf('className={s.head}')).toBeLessThan(src.indexOf('className={s.views}'));
  });
});
