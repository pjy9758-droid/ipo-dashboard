import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fmtYMD, shortDates } from '@/lib/format';
const css = (f: string) => readFileSync(`src/components/${f}`, 'utf-8');

describe('날짜 표기 통일: 26.12.23', () => {
  it('fmtYMD writes two-digit years, keeps years before 2000 in full, and leaves words alone', () => {
    expect(fmtYMD('2026-12-03')).toBe('26.12.3'); expect(fmtYMD('2026-12-23T01:00:00Z')).toBe('26.12.23');
    expect(fmtYMD('1997-03-02')).toBe('1997.3.2'); expect(fmtYMD('수집 전')).toBe('수집 전'); expect(fmtYMD()).toBe('—');
  });
  it('shortDates rewrites dates inside a sentence', () => {
    expect(shortDates('2027-02-28까지 행사, 2026-12-23 23:29')).toBe('27.2.28까지 행사, 26.12.23 23:29');
  });
  it('no component formats dates by hand any more', () => {
    const bad = readdirSync('src/components').filter(f => f.endsWith('.tsx')).flatMap(f => css(f).split('\n').filter(l => /replaceAll\('-', '\.'\)|replace\(\/-\/g, '\.'\)|slice\(5\)\.replace\('-', '\.'\)/.test(l)).map(l => `${f}: ${l.trim().slice(0, 80)}`));
    expect(bad).toEqual([]);
  });
});

describe('폰 제목 줄과 색깔 설명', () => {
  it('calendar and disclosures titles start where the menu does (20px)', () => {
    expect(css('calendar.module.css')).toMatch(/@media \(max-width: 960px\) \{\s*\.wrap \{ padding: 40px 20px 80px; \}/);
    expect(css('disclosures.module.css')).toMatch(/@media \(max-width: 960px\) \{ \.wrap \{ padding: 40px 20px 80px; \} \}/);
  });
  it('the colour legend of 심사 청구 순위 is off where the bars are off', () => {
    expect(css('brokers.module.css')).toMatch(/@media \(max-width: 640px\) \{ \.legendRow \{ display: none; \} \}/);
  });
});
