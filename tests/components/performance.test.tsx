// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { PerformanceSection } from '@/components/PerformanceSection';
import { rec } from '../helpers/record';
import { rolled } from '../helpers/rolled';

afterEach(cleanup);
const L = (id: string, inst: number, m6: number, uw = '한국투자증권') => rec({ id, name: id, dates: { listing: '2025-03-10' },
  offer: { underwriters: [uw], finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, amountKrw: 200e8 },
  results: { institutionalCompetition: inst }, prices: { month6: m6 } });
const rs = [L('a', 1200, 15_000), L('b', 1500, 9_000), L('c', 80, 7_000, 'NH투자증권')];

describe('딜 성과 분석', () => {
  it('starts on 기관경쟁률 with one row per bucket and returns per horizon', () => {
    render(<PerformanceSection records={rs} today="2026-12-15" />);
    const t = screen.getByTestId('perf-table');
    expect(within(t).getAllByRole('columnheader').map(c => c.textContent)).toEqual(['구간', '건수', '첫날', '1개월', '3개월', '6개월', '1년', '2년', '3년', '현재']);
    const top = rolled('1,000:1 이상', t)[0].closest('tr')!;
    expect(top.textContent).toContain('+20.0%');
    expect(top.textContent).toContain('상회 1/2');
    expect(top.getAttribute('data-few')).toBeNull();             // 건수 적어도 흐리게 하지 않음
  });
  it('switches factor, shows the average discount for brokers, and can show medians', () => {
    render(<PerformanceSection records={rs} today="2026-12-15" />);
    fireEvent.click(screen.getByRole('button', { name: '대표주관' }));
    const t = screen.getByTestId('perf-table');
    expect(within(t).getAllByRole('columnheader').at(-1)!.textContent).toBe('평균 할인율');
    expect(within(t).getByText('한투')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '중간값' }));
    expect(within(t).getByText('한투').closest('tr')!.textContent).toContain('+20.0%');
  });
});
