// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { BrokerBoard } from '@/components/BrokerBoard';
import { rec } from '../helpers/record';

afterEach(cleanup);
const pr = (name: string, filed: string, sponsors: string[], result: string) =>
  rec({ id: name, name, dates: { preReviewFiled: filed }, preReview: { sponsors, result, type: '신규상장' } });
const records = [
  pr('가', '2025-02-01', ['유진투자증권(주)'], '심사 승인'),
  pr('나', '2025-03-01', ['유진투자증권(주)', '미래에셋증권 주식회사'], '심사 철회'),
  pr('다', '2026-01-10', ['유진투자증권(주)'], '청구서 접수'),
  pr('라', '2025-05-01', ['상상인증권(주)'], '심사 승인'),
  pr('마', '2019-04-01', ['유진투자증권(주)'], '심사 승인'),
  pr('바', '2019-06-01', ['유진투자증권(주)'], '심사 승인'),
];

describe('BrokerBoard', () => {
  it('shows previous and current year blocks', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    expect(screen.getByText('25년 누적')).toBeTruthy();
    expect(screen.getByText('26년 누적')).toBeTruthy();
  });
  it('home broker badge and row', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    expect(screen.getByTestId('home-badge').textContent).toBe('26년 청구 1건');
    const row = screen.getByTestId('row-유진');
    expect(within(row).getAllByTestId('rate')[0].textContent).toBe('50%');
    expect(within(row).queryByText(/^가$/)).toBeNull();   // 승인 회사 이름은 표시하지 않음 (사용자 요청)
  });
  it('fixed tiers show zeros as –, others listed under 그 외', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    expect(within(screen.getByTestId('row-NH')).getAllByText('–').length).toBeGreaterThan(5);
    expect(screen.getByTestId('row-상상인')).toBeTruthy();
  });
  it('any two years can be picked and compared', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    fireEvent.change(screen.getByLabelText('비교 연도 1'), { target: { value: '2019' } });
    expect(screen.getByText('19년 누적')).toBeTruthy();
    expect(screen.queryByText('25년 누적')).toBeNull();
    const row = screen.getByTestId('row-유진');
    expect(within(row).getAllByTestId('rate')[0].textContent).toBe('100%');
    fireEvent.change(screen.getByLabelText('비교 연도 2'), { target: { value: '2025' } });
    expect(screen.getByText('25년 누적')).toBeTruthy();
    expect(within(screen.getByTestId('row-유진')).getAllByTestId('rate')[1].textContent).toBe('50%');
  });
  it('year options run from 2016 to this year', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const opts = within(screen.getByLabelText('비교 연도 1')).getAllByRole('option').map(o => o.textContent);
    expect(opts[0]).toBe('2016년');
    expect(opts.at(-1)).toBe('2026년');
  });
});
