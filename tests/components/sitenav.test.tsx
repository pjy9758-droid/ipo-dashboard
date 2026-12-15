// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { SiteNav, BrokerTabs } from '@/components/SiteNav';

afterEach(cleanup);
describe('broker menu', () => {
  it('one 주관사 menu item covers both pages', () => {
    render(<SiteNav current="league" />);
    expect(screen.queryByRole('link', { name: '리그테이블' })).toBeNull();
    const m = screen.getByRole('link', { name: '주관사' });
    expect(m.className).toMatch(/on/);
  });
  it('sub tabs switch between 심사 동향 and 리그테이블', () => {
    render(<BrokerTabs current="league" />);
    expect(screen.getByRole('link', { name: '리그테이블' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: '예비심사 동향' }).getAttribute('href')).toMatch(/^\/brokers\/?$/);
  });
});

describe('removed pages', () => {
  it('has no 거래소 조직 link', () => {
    render(<SiteNav current="home" />);
    expect(screen.queryByRole('link', { name: '거래소 조직' })).toBeNull();
  });
});

describe('brand', () => {
  it('shows the 유진투자증권 logo left of IPO.현황', () => {
    render(<SiteNav current="home" />);
    const img = screen.getByRole('img', { name: '유진투자증권' });
    expect(img.getAttribute('src')).toMatch(/\/ipo-dashboard\/eugene-symbol\.png$/);
    const logo = screen.getByRole('link', { name: /IPO.*현황/ });
    expect(img.compareDocumentPosition(logo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
