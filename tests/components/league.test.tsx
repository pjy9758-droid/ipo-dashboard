// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { LeagueBoard } from '@/components/LeagueBoard';
import { rec } from '../helpers/record';

afterEach(cleanup);
const E = 1e8;
const deal = (id: string, listing: string, syndicate: { name: string; role?: string; amount?: number; fee?: number }[]) =>
  rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000, syndicate } });
const records = [
  deal('가나', '2026-03-02', [{ name: '삼성증권', role: '대표', amount: 300 * E, fee: 9 * E }, { name: '유진투자증권(주)', role: '인수', amount: 100 * E }]),
  deal('다라', '2026-07-10', [{ name: '유진투자증권(주)', role: '대표', amount: 50 * E, fee: 2 * E }]),
  deal('마바', '2025-05-01', [{ name: '미래에셋증권', role: '대표', amount: 900 * E }]),
];
const T = '2026-12-15';

describe('LeagueBoard', () => {
  it('defaults to this year, ranked by underwriting amount, with share and bar', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    const rows = screen.getAllByTestId(/^league-/);
    expect(rows.map(r => r.dataset.testid)).toEqual(['league-삼성', 'league-유진']);
    expect(within(rows[0]).getByText('300억')).toBeTruthy();
    expect(within(rows[0]).getByText('점유율 66.7%')).toBeTruthy();
    expect(within(rows[0]).getByText('가나')).toBeTruthy();   // 최근 대표주관
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('삼성');
  });
  it('no broker is highlighted at first; one can be picked and cleared', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    expect(screen.getByTestId('league-유진').className).not.toMatch(/home/);
    expect(screen.queryByTestId('home-rank')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: '강조할 증권사' }), { target: { value: '유진' } });
    expect(screen.getByTestId('league-유진').className).toMatch(/home/);
    expect(screen.getByTestId('home-rank').textContent).toBe('유진 2위, 150억');
    fireEvent.change(screen.getByRole('combobox', { name: '강조할 증권사' }), { target: { value: '' } });
    expect(screen.getByTestId('league-유진').className).not.toMatch(/home/);
  });
  it('year and ranking key can be changed', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2025' } });
    expect(screen.getAllByTestId(/^league-/)[0].dataset.testid).toBe('league-미래');
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: 'all' } });
    fireEvent.click(screen.getByRole('button', { name: '대표주관 건수' }));
    expect(screen.getAllByTestId(/^league-/).length).toBe(3);
  });
  it('clicking the deal count lists the broker listings with role', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    const row = screen.getByTestId('league-유진');
    fireEvent.click(within(row).getByRole('button', { name: '유진 상장 2건 보기' }));
    const list = screen.getByTestId('deals-유진');
    expect(within(list).getAllByRole('link').map(a => a.textContent)).toEqual(['다라', '가나']);
    expect(list.textContent).toContain('대표');
    expect(list.textContent).toContain('인수');
    fireEvent.click(within(row).getByRole('button', { name: '유진 상장 2건 보기' }));
    expect(screen.queryByTestId('deals-유진')).toBeNull();
  });
  it('empty year says so', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2019' } });
    expect(screen.getByText('이 해에 인수 정보가 있는 상장 없음')).toBeTruthy();
  });
});

describe('league title on one line', () => {
  it('the headline is fitted to one line (shrinks instead of wrapping)', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    const h = screen.getByRole('heading', { level: 1 });
    expect(h.getAttribute('data-fit')).toBe('line');
    expect(h.style.whiteSpace).toBe('nowrap');
  });
});

describe('고른 기준의 칸 음영', () => {
  it('shades the column of the chosen ranking key in every row, and moves with it', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    const cols = () => screen.getAllByTestId(/^league-/).map(r => [...r.children].flatMap((c, i) => (c.hasAttribute('data-hit') ? [i] : [])));
    expect(cols()).toEqual(cols().map(() => [2]));
    fireEvent.click(screen.getByRole('button', { name: '대표주관 건수' })); expect(cols()).toEqual(cols().map(() => [3]));
    fireEvent.click(screen.getByRole('button', { name: '인수수수료' })); expect(cols()).toEqual(cols().map(() => [5]));
  });
});

describe('휴대폰에서 인수수수료를 고르면', () => {
  it('the fee column takes the place of the lead-count column', () => {
    const { container } = render(<LeagueBoard records={records} today={T} asOf={T} />);
    fireEvent.click(screen.getByRole('button', { name: '인수수수료' }));
    expect(container.querySelector('[data-key="fee"]')).toBeTruthy();
    const css = readFileSync('src/components/league.module.css', 'utf8'), phone = css.slice(css.indexOf('/* 휴대폰: 순위'));
    expect(phone).toMatch(/\[data-key='fee'\] \.row > :nth-child\(4\)[^{]*\{ display: none; \}/);
    expect(phone).toMatch(/\[data-key='fee'\] \.row > :nth-child\(6\)[^{]*\{ display: flex/);
  });
});
