// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { StatsBoard } from '@/components/StatsBoard';
import { SiteNav } from '@/components/SiteNav';
import { rec } from '../helpers/record';

afterEach(cleanup);
const T = '2026-12-15';
const L = (id: string, listing: string, p: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, dates: { listing }, ...p, offer: { finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, amountKrw: 100e8, ...p.offer } });
const rs = [
  L('a', '2026-03-01', { market: 'KOSPI', track: 'tech', results: { institutionalCompetition: 900 }, prices: { firstDayClose: 20_000, latest: 12_000 } }),
  L('b', '2026-05-01', { track: 'general', results: { institutionalCompetition: 100 }, prices: { firstDayClose: 9_000 }, offer: { finalPrice: 8_000 } }),
  L('c', '2025-05-01'),
  rec({ id: 'p1', dates: { preReviewFiled: '2026-02-01', reviewResult: '2026-04-02' }, reviewOutcome: 'approved' }),
];

describe('StatsBoard', () => {
  it('page title is plain, without a summary sentence', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('통계');
  });
  it('has the five sections', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    for (const h of ['연도별 상장', '수요예측 성과', '상장 후 성과', '예비심사', '상장 트랙별 성과'])
      expect(screen.getByRole('heading', { level: 2, name: new RegExp(h) })).toBeTruthy();
  });
  it('yearly rows show 2026 figures', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const row = within(screen.getByTestId('listed')).getByTestId('y-2026');
    expect(row.textContent).toContain('2곳');
    expect(row.textContent).toContain('200억');
    const perf = within(screen.getByTestId('after')).getByTestId('y-2026');
    expect(perf.textContent).toContain('+56.3%');          // (+100% + 12.5%) / 2
    const pricing = within(screen.getByTestId('pricing')).getByTestId('y-2026');
    expect(pricing.textContent).toContain('500.0:1');      // 기관경쟁률 중앙값
    expect(pricing.textContent).toContain('상단 이상 50%');
  });
  it('years with no data show a dash instead of zeros', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const r19 = within(screen.getByTestId('pricing')).getByTestId('y-2019');
    expect(r19.textContent).toContain('—');
  });
  it('track table lists known tracks', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const t = screen.getByTestId('tracks');
    expect(t.textContent).toContain('기술특례');
    expect(t.textContent).toContain('일반');
  });
});

describe('pricing by period', () => {
  it('switches 수요예측 성과 to quarters or months of a chosen year', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const sec = screen.getByTestId('pricing');
    fireEvent.click(within(sec).getByRole('button', { name: '분기별' }));
    expect(within(sec).getByTestId('p-2026Q1').textContent).toContain('1분기');
    expect(within(sec).getByTestId('p-2026Q1').textContent).toContain('900.0:1');   // a 3.1 상장
    expect(within(sec).getByTestId('p-2026Q2').textContent).toContain('100.0:1');   // b 5.1 상장
    fireEvent.change(within(sec).getByLabelText('연도'), { target: { value: '2025' } });
    expect(within(sec).getByTestId('p-2025Q2')).toBeTruthy();
    fireEvent.click(within(sec).getByRole('button', { name: '월별' }));
    expect(within(sec).getAllByTestId(/^p-2025-/)).toHaveLength(12);
  });
});

describe('track filter', () => {
  it('filters every section to one listing track', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    fireEvent.click(screen.getByRole('button', { name: '기술특례' }));
    expect(within(within(screen.getByTestId('listed')).getByTestId('y-2026')).getByText('1곳')).toBeTruthy();
    const perf = within(screen.getByTestId('after')).getByTestId('y-2026');
    expect(perf.textContent).toContain('+100.0%');          // a만 남음
    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    expect(within(within(screen.getByTestId('listed')).getByTestId('y-2026')).getByText('2곳')).toBeTruthy();
  });
  it('yearly listing rows show the track mix', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const row = within(screen.getByTestId('listed')).getByTestId('y-2026');
    expect(row.querySelector('[data-testid="track-mix"]')!.textContent).toContain('기술특례 1');
  });
});

describe('nav', () => {
  it('has a 통계 link', () => {
    render(<SiteNav current="stats" />);
    const a = screen.getByRole('link', { name: '통계' });
    expect(a.getAttribute('href')).toMatch(/^\/stats\/?$/);   // 테스트 환경의 Link는 끝 / 를 뺀다
    expect(a.className).not.toBe('');
  });
});
