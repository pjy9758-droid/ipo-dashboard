// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { ListingsBoard } from '@/components/ListingsBoard';
import { rec } from '../helpers/record';

beforeEach(() => localStorage.clear());
afterEach(cleanup);
const L = (id: string, listing: string, extra: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000, underwriters: ['유진투자증권(주)'] }, prices: { firstDayClose: 15000 }, ...extra });
const recs = [
  L('올해가', '2026-03-02', { results: { institutionalCompetition: 900 }, offer: { finalPrice: 10000, amountKrw: 500e8, underwriters: ['유진투자증권(주)'] } }),
  L('올해나', '2026-07-10', { market: 'KOSPI', prices: { firstDayClose: 30000 }, offer: { finalPrice: 10000, amountKrw: 100e8, underwriters: ['미래에셋증권'] } }),
  L('작년다', '2025-05-01'),
];
const T = '2026-12-15';
const names = () => screen.getAllByTestId('listing-row').map(r => within(r).getByRole('link').textContent);

describe('ListingsBoard', () => {
  it('defaults to this year, largest offering first (사용자 요청), with a headline and averages', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    expect(names()).toEqual(['올해가', '올해나']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2026년 상장 2곳');
    expect(screen.getByTestId('avg-firstDay').textContent).toContain('+125.0%');
  });
  it('year, market and broker filters', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2025' } });
    expect(names()).toEqual(['작년다']);
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2026' } });
    fireEvent.click(screen.getByRole('button', { name: '코스피' }));
    expect(names()).toEqual(['올해나']);
    fireEvent.click(screen.getByRole('button', { name: '코스피' }));
    fireEvent.change(screen.getByLabelText('대표주관'), { target: { value: '유진' } });
    expect(names()).toEqual(['올해가']);
  });
  it('columns can be turned on and off', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    const table = screen.getByRole('table');
    expect(within(table).queryByRole('columnheader', { name: /매출액/ })).toBeNull();
    fireEvent.click(within(screen.getByRole('group', { name: '항목 고르기' })).getByRole('button', { name: '매출액' }));
    expect(within(table).getByRole('columnheader', { name: /매출액/ })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('group', { name: '항목 고르기' })).getByRole('button', { name: '기관경쟁률' }));
    expect(within(table).queryByRole('columnheader', { name: /기관경쟁률/ })).toBeNull();
  });
  it('clicking a header sorts by that column', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /첫날 수익률/ }));
    expect(names()).toEqual(['올해나', '올해가']);
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /첫날 수익률/ }));
    expect(names()).toEqual(['올해가', '올해나']);
  });
});
