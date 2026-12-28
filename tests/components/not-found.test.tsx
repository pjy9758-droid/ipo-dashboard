// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import NotFound from '@/app/not-found';
afterEach(cleanup);
describe('없는 주소', () => {
  it('한글 안내와 메뉴, 검색창, 갈 곳을 보인다', () => {
    render(<NotFound />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('없는 주소입니다'); expect(screen.getByRole('combobox', { name: '회사·주관사 검색' })).toBeTruthy(); expect(screen.getByTestId('nav-top')).toBeTruthy();
    expect([...screen.getByTestId('nf-links').querySelectorAll('a')].map(a => a.getAttribute('href')!.replace(/([^/])$/, '$1/'))).toEqual(['/', '/subscriptions/', '/listings/']);
  });
});
