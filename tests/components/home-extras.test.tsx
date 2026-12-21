// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { TempCard, AllotCalc } from '@/components/HomeExtras';
import { rec } from '../helpers/record';

afterEach(cleanup);
const TODAY = '2026-12-21';
const L = (id: string, listing: string, comp: number, lock: number, close: number) =>
  rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000 }, results: { institutionalCompetition: comp, lockupRatio: lock }, prices: { firstDayClose: close } });

describe('IPO 온도계 카드', () => {
  it('shows the level and the three measures against the 1-year average', () => {
    const old = Array.from({ length: 20 }, (_, i) => L(`o${i}`, `2026-0${1 + (i % 6)}-10`, 500, 0.1, 12000));
    const hot = Array.from({ length: 10 }, (_, i) => L(`h${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 1000, 0.3, 20000));
    render(<TempCard records={[...old, ...hot]} today={TODAY} />);
    const card = screen.getByTestId('temp');
    expect(within(card).getByTestId('temp-level').textContent).toContain('뜨거움');
    expect(card.textContent).toContain('최근 10곳');
    expect(card.textContent).toContain('1,000:1');
    expect(card.textContent).toContain('+100.0%');
    expect(card.textContent).toContain('1년 평균');
  });
  it('draws nothing with too few listings', () => {
    const { container } = render(<TempCard records={[]} today={TODAY} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('청약 배정 계산기', () => {
  const up = rec({ id: 'u', name: '청약예정', dates: { subscriptionStart: '2026-12-28' }, offer: { finalPrice: 10000, underwriters: [], allotment: { retail: { pct: [25, 25], shares: [1_000_000, 1_000_000] } } }, results: { retailCompetition: 1000 } });
  it('estimates equal and pro-rata shares from the deposit, and says it is an estimate', () => {
    render(<AllotCalc records={[up]} today={TODAY} />);
    const box = screen.getByTestId('allot');
    fireEvent.change(within(box).getByLabelText('증거금'), { target: { value: '1000000' } });
    fireEvent.change(within(box).getByLabelText('청약 건수'), { target: { value: '500000' } });
    const out = within(box).getByTestId('allot-result').textContent!;
    expect(out).toContain('200주');
    expect(out).toContain('균등 1주');
    expect(out).toContain('비례 0.1주');
    expect(box.textContent).toContain('예상');
  });
  it('a company without competition yet uses the expected competition you type', () => {
    const noComp = { ...up, results: {} };
    render(<AllotCalc records={[noComp]} today={TODAY} />);
    const box = screen.getByTestId('allot');
    expect((within(box).getByLabelText('경쟁률') as HTMLInputElement).value).toBe('1000');   // 기본 예상값
  });
});
