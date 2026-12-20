// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { FilterBar, FilterGroup } from '@/components/FilterGroup';

afterEach(cleanup);

describe('FilterGroup (모든 페이지 공통 고르기 양식)', () => {
  it('keeps the label and its options together in one named group', () => {
    render(<FilterBar><FilterGroup label="시장"><button type="button">코스피</button></FilterGroup></FilterBar>);
    const g = screen.getByRole('group', { name: '시장' });
    expect(g.firstElementChild!.textContent).toBe('시장');
    expect(within(g).getByRole('button', { name: '코스피' })).toBeTruthy();
  });
  it('on phones each group is its own row: label column, options wrapping under the options', () => {
    const css = readFileSync('src/components/filtergroup.module.css', 'utf-8');
    const phone = css.slice(css.indexOf('@media (max-width: 640px)'));
    expect(phone).toMatch(/\.grp\s*\{[^}]*grid-template-columns:\s*52px\s+minmax\(0,\s*1fr\)/);
    expect(css).toMatch(/\.opts\s*\{[^}]*flex-wrap:\s*wrap/);
  });
});

describe('pages use the shared filter groups', () => {
  for (const f of ['ListingsBoard', 'CalendarBoard', 'DealsBoard', 'BrokerBoard', 'LeagueBoard', 'CompeteBoard', 'HoldingsBoard']) {
    it(`${f} builds its filters from FilterGroup`, () => {
      const src = readFileSync(`src/components/${f}.tsx`, 'utf-8');
      expect(src).toContain('<FilterGroup');
      expect(src).not.toMatch(/className=\{s\.lab\}/);
    });
  }
});

describe('home filters and 업종 alignment', () => {
  it('home uses FilterGroup and 업종 reads from the left', () => {
    const src = readFileSync('src/components/Dashboard.tsx', 'utf-8');
    expect(src).toContain('<FilterGroup label="시장">');
    expect(src).not.toContain('s.chipLabel');
    expect(readFileSync('src/components/dashboard.module.css', 'utf-8')).toMatch(/\.col\.indCol\s*\{\s*text-align:\s*left/);
  });
});

describe('labels fit the phone label column', () => {
  it('league uses the short label 기준', () => {
    const src = readFileSync('src/components/LeagueBoard.tsx', 'utf-8');
    expect(src).toContain('<FilterGroup label="기준"');
    expect(src).not.toContain('label="순위 기준"');
  });
});
