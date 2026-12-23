// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { Dashboard } from '@/components/Dashboard';
import { DealsBoard } from '@/components/DealsBoard';
import { rec } from '../helpers/record';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const meta = { updatedAt: '2026-12-24T00:00:00Z', sources: {} } as never;
const phone = (on: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: /max-width/.test(q) ? on : !on, addEventListener() {}, removeEventListener() {} }));
const rs = Array.from({ length: 75 }, (_, i) => rec({ id: `l${i}`, name: `상장${i}`, dates: { preReviewFiled: '2026-01-02', listing: `2026-0${1 + (i % 9)}-10` } }));
const news = Array.from({ length: 12 }, (_, i) => ({ title: `공모주 청약 기사 ${i}`, url: `https://e.com/${i}`, source: `언론${i}`, published: '2026-12-20T00:00:00Z' }));
const rows = () => screen.getAllByTestId('company-row').length;

describe('폰 홈: 목록은 10곳, 뉴스는 3건부터', () => {
  it('phones start with 10 companies and open 20, then 50 more', () => {
    phone(true); render(<Dashboard records={rs} meta={meta} today="2026-12-24" />);
    expect(rows()).toBe(10);
    fireEvent.click(screen.getByRole('button', { name: /더 보기.*65곳 남음/ }));
    expect(rows()).toBe(20);
    fireEvent.click(screen.getByRole('button', { name: /더 보기.*55곳 남음/ })); expect(rows()).toBe(70);
  });
  it('PC starts with 10 as well', () => {
    phone(false); render(<Dashboard records={rs} meta={meta} today="2026-12-24" />);
    expect(rows()).toBe(10); fireEvent.click(screen.getByRole('button', { name: /더 보기.*65곳 남음/ })); expect(rows()).toBe(20);
  });
  it('news shows on phones, three at first', () => {
    phone(true); render(<Dashboard records={rs} meta={meta} today="2026-12-24" news={news} />);
    const box = within(screen.getByTestId('news')); expect(box.getByRole('list').getAttribute('data-fold')).toBe('3');
    fireEvent.click(box.getByRole('button', { name: /더보기 \(9건 더\)/ })); expect(box.getByRole('list').getAttribute('data-fold')).toBeNull();
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/\.flow, \.chips, \.drops, \.trend \{ display: none !important; \}/);
    expect(document.body.textContent).toContain('단계별 숫자, 필터, 그래프는 PC 화면에서');
  });
  it('the fold hides rows on phones only', () => {
    const css = readFileSync('src/app/globals.css', 'utf-8');
    expect(css).toMatch(/@media \(max-width: 640px\) \{[^@]*\[data-fold="3"\] > li:nth-child\(n \+ 4\)/);
  });
});

describe('폰 유사 딜 찾기: 조건 접기', () => {
  it('keeps the base company and the search out, and folds the rest behind a button that says what applies', () => {
    render(<DealsBoard records={rs} today="2026-12-24" asOf="2026-12-24" />);
    const b = screen.getByRole('button', { name: /조건 더 보기/ });
    expect(b.textContent).toContain('2024년부터'); expect(b.getAttribute('aria-expanded')).toBe('false');
    const folded = [...document.querySelectorAll('[role=group][data-more]')].map(g => g.querySelector('span')!.textContent);
    expect(folded).toEqual(['기간', '공모금액', '시장', '테마', '기술평가']);
    fireEvent.change(screen.getByLabelText('공모금액 최소 (억)'), { target: { value: '100' } });
    expect(b.textContent).toContain('1개 적용');
    fireEvent.click(b); expect(b.getAttribute('aria-expanded')).toBe('true'); expect(b.textContent).toContain('조건 접기');
  });
  it('the search box is plain on phones and still stands out on PC', () => {
    const css = readFileSync('src/components/deals.module.css', 'utf-8');
    expect(css).toMatch(/\.qbox \{ width: 280px; background: var\(--accent-weak\)/);
    expect(css).toMatch(/@media \(max-width: 640px\) \{\s*\.qbox\.qbox \{ background: var\(--g100\)/);
  });
});

describe('폰: 분기 성적의 색깔 설명', () => {
  it('comes before the quarter boxes on phones', () => {
    const css = readFileSync('src/components/homepricing.module.css', 'utf-8');
    expect(css).toMatch(/@media \(max-width: 960px\) \{\s*\.wrap \{ margin-top: 36px; display: flex; flex-direction: column; \}\s*\.grid \{ order: 1;/);
  });
});
