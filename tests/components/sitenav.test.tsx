// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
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
  it('no company logo or company name: brand text only', () => {
    render(<SiteNav current="home" />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('link', { name: /IPO.*현황/ })).toBeTruthy();
    expect(document.body.textContent).not.toContain('유진');
  });
  it('holdings menu is 주관사 물량 at /holdings/', () => {
    render(<SiteNav current="holdings" />);
    const m = screen.getByRole('link', { name: '주관사 물량' });
    expect(m.getAttribute('href')).toMatch(/^\/holdings\/?$/);
    expect(m.className).toMatch(/on/);
  });
});

describe('경쟁력 tab', () => {
  it('sits after 리그테이블 and keeps 주관사 highlighted', () => {
    render(<BrokerTabs current="compete" />);
    expect(screen.getAllByRole('link').map(a => a.textContent)).toEqual(['예비심사 동향', '리그테이블', '경쟁력']);
    expect(screen.getByRole('link', { name: '경쟁력' }).getAttribute('aria-current')).toBe('page');
    cleanup();
    render(<SiteNav current="compete" />);
    expect(screen.getByRole('link', { name: '주관사' }).className).toMatch(/on/);
  });
});

describe('site search', () => {
  it('every page has the company search box in the navigation', () => {
    render(<SiteNav current="stats" />);
    expect(screen.getByRole('combobox', { name: '회사·주관사 검색' })).toBeTruthy();
  });
});

