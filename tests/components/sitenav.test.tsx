// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { SiteNav } from '@/components/SiteNav';

afterEach(cleanup);
const top = () => within(screen.getByTestId('nav-top')).getAllByRole('link').filter(a => !a.closest('[data-testid="nav-drop"]'));
const sub = () => screen.queryByTestId('nav-sub');

describe('묶음 메뉴', () => {
  it('the top row has seven groups (no 홈: the logo goes home), AI에게 묻기 last', () => {
    render(<SiteNav current="home" />);
    expect(top().map(a => a.textContent!.replace(/실무$/, ''))).toEqual(['일정', 'IPO 기업', '딜 분석', '주관사', '통계', '공시·정책', 'AI에게 묻기']);
  });
  it('a group opens its first page', () => {
    render(<SiteNav current="home" />);
    const href = (n: string) => top().find(a => a.textContent!.replace(/실무$/, '') === n)!.getAttribute('href');
    expect(href('일정')).toMatch(/^\/subscriptions\/?$/);   // 청약 한눈에 보기가 맨 앞 (사용자 요청)
    expect(href('IPO 기업')).toMatch(/^\/listings\/?$/);
    expect(href('통계')).toMatch(/^\/stats\/?$/);
    expect(href('주관사')).toMatch(/^\/brokers\/?$/);
    expect(href('공시·정책')).toMatch(/^\/policy\/?$/);
    expect(href('딜 분석')).toMatch(/^\/deals\/?$/);
    expect(href('AI에게 묻기')).toMatch(/^\/ask\/?$/);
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
    expect(tabs.map(a => a.textContent)).toEqual(['청약 한눈에 보기', '공모 캘린더', '주간 리포트', '오버행', '공모주 청약 안내']);
    expect(tabs[3].getAttribute('aria-current')).toBe('page');
  });
  it('groups hold the right pages', () => {
    const tabsOf = (c: Parameters<typeof SiteNav>[0]['current']) => { cleanup(); render(<SiteNav current={c} />); return within(sub()!).getAllByRole('link').map(a => a.textContent); };
    expect(tabsOf('listings')).toEqual(['상장기업 리스트', '심사 대기 현황']);
    expect(tabsOf('stats-after')).toEqual(['개요', '예비심사', '수요예측', '섹터·테마', '상장 후 성과']);
    expect(tabsOf('league')).toEqual(['심사 청구 순위', '리그테이블', '업종별 강점', '보유 물량']);
    expect(tabsOf('policy')).toEqual(['정책·규제', '공시 검색']);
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
  it('holdings tab is 보유 물량 at /holdings/', () => {
    render(<SiteNav current="holdings" />);
    const m = within(sub()!).getByRole('link', { name: '보유 물량' });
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
    expect(hl.map(a => a.textContent)).toEqual(['AI에게 묻기']);
    expect(within(screen.getByTestId('nav-sub')).queryByRole('link', { name: 'AI에게 묻기' })).toBeNull();
  });
  it('the highlight is a red outlined pill with no extra AI mark (the name already says AI)', () => {
    const css = readFileSync('src/components/sitenav.module.css', 'utf8');
    expect(css).toMatch(/a\[data-hl\]\s*\{[^}]*color:\s*var\(--accent\)[^}]*border:\s*1\.5px solid var\(--accent\)[^}]*border-radius:\s*999px/i);
    expect(css).not.toContain("content: 'AI'");
  });
});


describe('page headings follow the renamed menus', () => {
  it('each renamed page has a heading that matches its tab', () => {
    const h = (f: string) => readFileSync(`src/components/${f}`, 'utf8').match(/<FitLine>([^<{]+)<\/FitLine>/)?.[1].trim();
    expect(h('CompeteBoard.tsx')).toBe('주관사 업종별 강점');
    expect(h('DealsBoard.tsx')).toBe('유사 딜 찾기');
    expect(h('RisksBoard.tsx')).toBe('투자위험 비교');
    expect(h('EstimatesBoard.tsx')).toBe('추정 실적 검증');
    expect(h('DisclosureSearch.tsx')).toBe('공시 검색');
  });
});

describe('phone menu fits', () => {
  it('the logo links home and there is no separate 홈 menu', () => {
    render(<SiteNav current="home" />);
    expect(screen.getByRole('link', { name: 'ipoipoipo' }).getAttribute('href')).toBe('/');
    expect(top().find(a => a.textContent === '홈')).toBeUndefined();
  });
  it('a phone-only AI에게 묻기 link sits beside the logo, and the one in the menu row hides on phones', () => {
    render(<SiteNav current="home" />);
    expect(screen.getByTestId('nav-ai-mobile').getAttribute('href')).toMatch(/^\/ask\/?$/);
    const css = readFileSync('src/components/sitenav.module.css', 'utf8');
    expect(css).toMatch(/\.aiMobile\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/@media \(max-width: 960px\)\s*\{[^@]*\.links a\[data-hl\]\s*\{\s*display:\s*none/);
    expect(css).toMatch(/@media \(max-width: 960px\)\s*\{[^@]*\.aiMobile\s*\{[^}]*display:\s*inline-flex/);
  });
});


describe('AI mark inside the name', () => {
  it('the AI letters of AI에게 묻기 are wrapped so they can be shaded red, with no badge after the name', () => {
    render(<SiteNav current="home" />);
    const links = screen.getAllByRole('link', { name: 'AI에게 묻기' });
    for (const a of links) expect(a.querySelector('[data-ai]')?.textContent).toBe('AI');
    const css = readFileSync('src/components/sitenav.module.css', 'utf8');
    expect(css).toMatch(/\[data-ai\]\s*\{[^}]*background:\s*var\(--accent\)[^}]*color:\s*#fff/);
    expect(css).not.toContain("content: 'AI'");
  });
});

describe('phone search stays on the first row', () => {
  it('the phone search is only a magnifier wide, so it never wraps', () => {
    const css = readFileSync('src/components/sitenav.module.css', 'utf8');
    expect(css).toMatch(/\.searchDesk \{ order: 2; min-width: 0; flex: 0 0 auto;/);
  });
});

describe('위 메뉴에 마우스를 올리면 하위 메뉴 미리보기', () => {
  it('each group with several pages carries a drop-down of its pages, clickable', () => {
    render(<SiteNav current="home" />);
    const drops = screen.getAllByTestId('nav-drop');
    expect(drops).toHaveLength(6);                      // AI에게 묻기는 한 페이지라 없음
    const stats = drops.find(d => d.getAttribute('aria-label') === '통계 하위 메뉴')!;
    const links = within(stats).getAllByRole('link');
    expect(links.map(a => a.textContent)).toEqual(['개요', '예비심사', '수요예측', '섹터·테마', '상장 후 성과']);
    expect(links[4].getAttribute('href')).toMatch(/^\/stats\/after\/?$/);
  });
  it('the drop-down shows on hover and keyboard focus, and never on phones', () => {
    const css = readFileSync('src/components/sitenav.module.css', 'utf-8');
    expect(css).toMatch(/\.item:hover\s+\.drop/);
    expect(css).toMatch(/\.item:focus-within\s+\.drop/);
    expect(css).toMatch(/@media \(max-width: 960px\)\s*\{[^}]*\.drop\s*\{\s*display:\s*none\s*!important/);
  });
});


describe('실무 표시', () => {
  it('marks only the practitioner groups (딜 분석, 주관사) with a small 실무 tag', () => {
    render(<SiteNav current="home" />);
    const tags = screen.getAllByTestId('work-tag');
    expect(tags.map(t => t.closest('a')!.textContent!.replace('실무', ''))).toEqual(['딜 분석', '주관사']);
  });
});

describe('실무 화면 인쇄하기', () => {
  it('shows a print button only on pages in the 실무 groups, and it opens the print dialog', () => {
    const spy = vi.spyOn(window, 'print').mockImplementation(() => {});
    render(<SiteNav current="deals" />);
    fireEvent.click(screen.getByRole('button', { name: '인쇄하기' }));
    expect(spy).toHaveBeenCalled();
    cleanup();
    render(<SiteNav current="calendar" />);
    expect(screen.queryByRole('button', { name: '인쇄하기' })).toBeNull();
    spy.mockRestore();
  });
  it('printing leaves out menus, footer and filters and lets wide tables show whole', () => {
    const css = readFileSync('src/app/globals.css', 'utf-8');
    const pr = css.slice(css.indexOf('@media print'));
    expect(pr).toMatch(/nav,[^{]*footer,[^{]*\[data-noprint\][^{]*\{[^}]*display:\s*none/);
    expect(pr).toMatch(/overflow:\s*visible/);
  });
});
