// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { QueueBoard } from '@/components/QueueBoard';
import { SiteNav } from '@/components/SiteNav';
import { rec } from '../helpers/record';

afterEach(cleanup);
const T = '2026-12-18';
const rs = [
  rec({ id: 'k1', name: 'k1', market: 'KOSDAQ', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-05-01', reviewResult: '2026-07-20' } }),   // 80일
  rec({ id: 'w1', name: '오래기다림', market: 'KOSDAQ', dates: { preReviewFiled: '2026-08-10' }, preReview: { sponsors: ['유진투자증권'] } }),
  rec({ id: 'w2', name: '최근청구', market: 'KOSDAQ', dates: { preReviewFiled: '2026-12-01' } }),
  rec({ id: 'sp', name: '어느스팩', market: 'KOSDAQ', listingType: 'spac', dates: { preReviewFiled: '2026-12-10' } }),
];

describe('QueueBoard', () => {
  it('ranks waiting companies, longest wait first, against the market median', () => {
    render(<QueueBoard records={rs} today={T} asOf={T} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2곳');
    const rows = screen.getAllByTestId('q-row');
    expect(rows[0].textContent).toContain('오래기다림'); expect(rows[0].textContent).toContain('130일');
    expect(rows[0].textContent).toContain('중간값보다 50일 더'); expect(rows[0].textContent).toContain('유진');
    expect(rows[1].textContent).toContain('63일 남음');
    expect(within(rows[0]).getByRole('link', { name: '오래기다림' }).getAttribute('href')).toMatch(/\/company\/w1\/?$/);
    expect(screen.getByTestId('q-bench').textContent).toContain('코스닥 80일');
  });
  it('leaves SPACs out by default and can include them', () => {
    render(<QueueBoard records={rs} today={T} asOf={T} />);
    expect(screen.queryByText('어느스팩')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: '스팩 포함' }));
    expect(screen.getByText('어느스팩')).toBeTruthy();
  });
});

describe('nav', () => {
  it('has a 심사 경과 link', () => {
    render(<SiteNav current="queue" />);
    expect(screen.getAllByRole('link', { name: '심사 대기 현황' })[0].getAttribute('href')).toMatch(/^\/queue\/?$/);
  });
});
