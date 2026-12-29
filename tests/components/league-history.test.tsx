// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { LeagueBoard } from '@/components/LeagueBoard';
import { rec } from '../helpers/record';

afterEach(cleanup);
const E = 1e8, T = '2026-12-15';
const deal = (id: string, listing: string, syndicate: { name: string; role?: string; amount?: number }[], x = {}) => rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000, syndicate }, ...x });
const records = [
  deal('가나', '2026-03-02', [{ name: '삼성증권', role: '대표', amount: 300 * E }]),
  deal('다라', '2025-07-10', [{ name: '삼성증권', role: '인수', amount: 50 * E }, { name: '미래에셋증권', role: '대표', amount: 900 * E }]),
  deal('마바', '2016-05-01', [{ name: '삼성증권', role: '공동', amount: 100 * E }]),
  deal('사아', '2016-06-01', [{ name: '삼성증권', role: '대표', amount: 70 * E }], { listingType: 'spac' }),
];
const open = () => { render(<LeagueBoard records={records} today={T} asOf={T} />); fireEvent.click(screen.getByRole('button', { name: '삼성 연도별 이력 보기' })); return within(screen.getByTestId('history-삼성')); };
const names = (b: ReturnType<typeof open>) => b.getAllByRole('link').map(a => a.textContent);
describe('리그테이블에서 증권사 이름을 누르면', () => {
  it('2016년 이후 해마다 인수금액과 순위, 참여한 상장이 나온다', () => {
    const b = open(); expect(names(b)).toEqual(['마바', '사아', '다라', '가나']);
    expect(screen.getByTestId('history-삼성').querySelector('p')!.textContent).toBe('삼성, 2016년 이후 인수금액 520억, 상장 4건');
    const years = b.getAllByRole('button', { name: /^\d{4}년 / }); expect(years).toHaveLength(11); expect(years[0].getAttribute('aria-label')).toBe('2026년 300억 1위 1건 보기');
    expect(years[1].textContent).toContain('50억'); expect(years[1].textContent).toContain('2위'); expect((years[2] as HTMLButtonElement).disabled).toBe(true);
  });
  it('연도와 역할로 좁힌다. 위의 상장 유형을 따른다', () => {
    const b = open(); fireEvent.click(b.getByRole('button', { name: /^2016년/ })); expect(names(b)).toEqual(['마바', '사아']);
    fireEvent.click(b.getByRole('button', { name: '공동 1' })); expect(names(b)).toEqual(['마바']);
    fireEvent.click(b.getByRole('button', { name: '모든 연도 보기' })); expect(names(b)).toEqual(['마바', '사아', '다라', '가나']);
    fireEvent.click(screen.getByRole('button', { name: '일반' })); expect(names(within(screen.getByTestId('history-삼성')))).toEqual(['마바', '다라', '가나']);
  });
  it('건수를 누르면 이력은 닫히고, 빈 곳을 눌러도 닫힌다', () => {
    open(); fireEvent.click(screen.getByRole('button', { name: '삼성 상장 1건 보기' })); expect(screen.queryByTestId('history-삼성')).toBeNull(); expect(screen.getByTestId('deals-삼성')).toBeTruthy();
    fireEvent.click(document.body); expect(screen.queryByTestId('deals-삼성')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '삼성 연도별 이력 보기' })); fireEvent.click(screen.getByTestId('history-삼성').querySelector('p')!); expect(screen.getByTestId('history-삼성')).toBeTruthy();
    fireEvent.click(document.body); expect(screen.queryByTestId('history-삼성')).toBeNull();
  });
});
