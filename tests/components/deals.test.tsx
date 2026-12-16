// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { DealsBoard } from '@/components/DealsBoard';
import { SiteNav } from '@/components/SiteNav';
import { rec } from '../helpers/record';

afterEach(cleanup);
const T = '2026-12-15';
const D = (id: string, listing: string, o: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, ...o, dates: { listing, ...o.dates }, offer: { underwriters: ['유진투자증권'], amountKrw: 300e8, finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, ...o.offer } });
const rs = [
  D('가바이오', '2026-03-02', { financials: { industry: '의약품 제조업' }, offer: { valuation: { model: 'PSR', multiple: 5, perShare: 15_000 } }, results: { institutionalCompetition: 800 }, prices: { firstDayClose: 20_000 } }),
  D('나테크', '2025-05-02', { market: 'KOSPI', offer: { underwriters: ['NH투자증권'], amountKrw: 2000e8, valuation: { model: 'EV/EBITDA', multiple: 12, perShare: 12_500 } } }),
  D('다장비', '2020-01-10'),
];
const names = () => within(screen.getByTestId('deals')).getAllByTestId('deal-name').map(e => e.textContent);

describe('유사 딜', () => {
  it('lists deals from two years back by default with a summary', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    expect(names()).toEqual(['가바이오', '나테크']);
    expect(screen.getByTestId('sum-count').textContent).toContain('2건');
    expect(screen.getByTestId('sum-discount').textContent).toContain('26.7%');   // 실제 할인율 33.3%, 20.0% → 26.7
  });
  it('filters by start year, market, amount and text', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    fireEvent.change(screen.getByLabelText('시작 연도'), { target: { value: '2016' } });
    expect(names()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: '코스피' }));
    expect(names()).toEqual(['나테크']);
    fireEvent.click(screen.getByRole('button', { name: '코스피' }));
    fireEvent.change(screen.getByLabelText('공모금액 최소 (억)'), { target: { value: '1000' } });
    expect(names()).toEqual(['나테크']);
    fireEvent.change(screen.getByLabelText('공모금액 최소 (억)'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('회사명·업종·제품 검색'), { target: { value: '의약' } });
    expect(names()).toEqual(['가바이오']);
  });
  it('shows valuation model stats for the chosen deals', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    const t = screen.getByTestId('models');
    expect(within(t).getByTestId('m-PSR').textContent).toContain('5.0배');
    expect(within(t).getByTestId('m-EV/EBITDA').textContent).toContain('20.0%');
  });
  it('compares brokers, 유진 first by default, and lets the user change them', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    const t = screen.getByTestId('broker-compare');
    expect((within(t).getByLabelText('비교 증권사 1') as HTMLSelectElement).value).toBe('유진');
    expect(within(t).getByTestId('b-유진').textContent).toContain('1건');
    fireEvent.change(within(t).getByLabelText('비교 증권사 1'), { target: { value: 'NH' } });
    expect(within(t).getByTestId('b-NH').textContent).toContain('2,000억');
  });
  it('company names link to the company page', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    expect(screen.getAllByTestId('deal-name')[0].closest('a')!.getAttribute('href')).toMatch(/\/company\/가바이오\/?$/);
  });
});

describe('nav', () => {
  it('has a 유사 딜 link', () => {
    render(<SiteNav current="deals" />);
    const a = screen.getByRole('link', { name: '유사 딜' });
    expect(a.getAttribute('href')).toMatch(/^\/deals\/?$/);
    expect(a.getAttribute('aria-current')).toBe('page');
  });
});
