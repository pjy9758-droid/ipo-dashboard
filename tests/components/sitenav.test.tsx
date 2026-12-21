// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { SiteNav } from '@/components/SiteNav';

afterEach(cleanup);
const top = () => within(screen.getByTestId('nav-top')).getAllByRole('link');
const sub = () => screen.queryByTestId('nav-sub');

describe('묶음 메뉴', () => {
  it('the top row has eight groups, 신고서 Q&A on its own', () => {
    render(<SiteNav current="home" />);
    expect(top().map(a => a.textContent)).toEqual(['홈', '일정', 'IPO 기업', '통계', '주관사', '딜 분석', '공시·정책', '신고서 Q&A']);
  });
  it('a group opens its first page', () => {
    render(<SiteNav current="home" />);
    const href = (n: string) => top().find(a => a.textContent === n)!.getAttribute('href');
    expect(href('일정')).toMatch(/^\/calendar\/?$/);
    expect(href('IPO 기업')).toMatch(/^\/listings\/?$/);
    expect(href('통계')).toMatch(/^\/stats\/?$/);
    expect(href('주관사')).toMatch(/^\/brokers\/?$/);
    expect(href('공시·정책')).toMatch(/^\/policy\/?$/);
    expect(href('딜 분석')).toMatch(/^\/deals\/?$/);
    expect(href('신고서 Q&A')).toMatch(/^\/ask\/?$/);
    expect(document.querySelector('a[href^="/peers"]')).toBeNull();   // 비교회사 사전은 없앰
  });
  it('home has no second row', () => {
    render(<SiteNav current="home" />);
    expect(sub()).toBeNull();
  });
  it('a page in a group highlights the group and shows its tabs, current one marked', () => {
    render(<SiteNav current="overhang" />);
    expect(top().find(a => a.textContent === '일정')!.className).toMatch(/on/);
    const tabs = within(sub()!).getAllByRole('link');
    expect(tabs.map(a => a.textContent)).toEqual(['공모 캘린더', '주간 리포트', '오버행']);
    expect(tabs[2].getAttribute('aria-current')).toBe('page');
  });
  it('groups hold the right pages', () => {
    const tabsOf = (c: Parameters<typeof SiteNav>[0]['current']) => { cleanup(); render(<SiteNav current={c} />); return within(sub()!).getAllByRole('link').map(a => a.textContent); };
    expect(tabsOf('listings')).toEqual(['상장 리스트', '심사 경과']);
    expect(tabsOf('stats-after')).toEqual(['개요', '예비심사', '수요예측', '상장 후 성과', '섹터·테마']);
    expect(tabsOf('league')).toEqual(['예비심사 순위', '리그테이블', '경쟁력', '주관사 물량']);
    expect(tabsOf('policy')).toEqual(['정책·규제', 'DART 공시']);
  });
  it('broker pages no longer draw their own tab row', () => {
    for (const p of ['brokers', 'league', 'compete']) expect(readFileSync(`src/app/${p}/page.tsx`, 'utf-8')).not.toContain('BrokerTabs');
  });
});

describe('brand and search', () => {
  it('brand text only, no company name', () => {
    render(<SiteNav current="home" />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('link', { name: 'ipoipoipo' }).getAttribute('href')).toMatch(/^\/?$/);
    expect(document.body.textContent).not.toContain('유진');
  });
  it('every page has the company search box', () => {
    render(<SiteNav current="stats" />);
    expect(screen.getByRole('combobox', { name: '회사·주관사 검색' })).toBeTruthy();
  });
  it('holdings tab is 주관사 물량 at /holdings/', () => {
    render(<SiteNav current="holdings" />);
    const m = screen.getByRole('link', { name: '주관사 물량' });
    expect(m.getAttribute('href')).toMatch(/^\/holdings\/?$/);
    expect(m.className).toMatch(/on/i);
  });
});

describe('사이트 이름 ipoipoipo', () => {
  it('no page title or code still says IPO 현황', () => {
    const files = execSync('grep -rl "IPO 현황" src || true', { encoding: 'utf-8' }).trim();
    expect(files).toBe('');
    expect(readFileSync('src/app/layout.tsx', 'utf-8')).toContain("title: 'ipoipoipo'");
  });
});

describe('신고서 Q&A stands out in the top menu', () => {
  it('only the Q&A link is marked for the highlight color, and the 딜 분석 tabs no longer hold it', () => {
    render(<SiteNav current="deals" />);
    const hl = top().filter(a => a.hasAttribute('data-hl'));
    expect(hl.map(a => a.textContent)).toEqual(['신고서 Q&A']);
    expect(within(screen.getByTestId('nav-sub')).queryByRole('link', { name: '신고서 Q&A' })).toBeNull();
  });
  it('the highlight is dark bold text with a red AI mark', () => {
    const css = readFileSync('src/components/sitenav.module.css', 'utf8');
    expect(css).toMatch(/a\[data-hl\]\s*\{[^}]*color:\s*#191f28[^}]*font-weight:\s*700/i);
    expect(css).toMatch(/\[data-hl\]::after\s*\{[^}]*content:\s*'AI'[^}]*background:\s*(#c8283e|var\(--accent\))[^}]*color:\s*#fff/i);
    expect(css).not.toContain('#2f5bd3');
  });
});

