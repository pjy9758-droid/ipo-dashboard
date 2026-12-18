// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { SiteFooter } from '@/components/SiteFooter';

afterEach(cleanup);
describe('SiteFooter (유의사항)', () => {
  it('states sources, not investment advice, estimates, update time and where to check originals', () => {
    render(<SiteFooter updatedAt="2026-12-17T22:04:00Z" />);
    const f = screen.getByRole('contentinfo');
    const t = f.textContent!;
    expect(screen.getByRole('heading', { name: '유의사항' })).toBeTruthy();
    expect(t).toContain('DART'); expect(t).toContain('KIND'); expect(t).toContain('KRX');
    expect(t).toContain('투자 권유가 아닙니다');
    expect(t).toContain('추정');
    expect(t).toContain('2026-12-18 07:04');       // KST
    expect(t).toContain('하루 2번');
    expect(screen.getByRole('link', { name: 'DART 전자공시' }).getAttribute('href')).toBe('https://dart.fss.or.kr');
    expect(screen.getByRole('link', { name: 'KIND' }).getAttribute('href')).toBe('https://kind.krx.co.kr');
  });
  it('says the data has not been collected yet when there is no update time', () => {
    render(<SiteFooter />);
    expect(screen.getByRole('contentinfo').textContent).toContain('수집 전');
  });
});

describe('footer admin link', () => {
  afterEach(cleanup);
  it('has a small 관리 link to the admin page', () => {
    render(<SiteFooter updatedAt="2026-12-18T00:00:00Z" />);
    expect(screen.getByRole('link', { name: '관리' }).getAttribute('href')).toMatch(/^\/admin\/?$/);
  });
});

describe('visit count next to 관리', () => {
  afterEach(cleanup);
  it('shows today and total visits as bare numbers in brackets after the 관리 link', () => {
    const { container } = render(<SiteFooter updatedAt="2026-12-18T00:00:00Z" visits={{ today: 12, total: 3456 }} />);
    expect(container.querySelector('[data-testid="visits"]')!.textContent).toBe('(12) (3,456)');
  });
  it('shows nothing when there is no count yet', () => {
    const { container } = render(<SiteFooter updatedAt="2026-12-18T00:00:00Z" />);
    expect(container.querySelector('[data-testid="visits"]')).toBeNull();
  });
});
