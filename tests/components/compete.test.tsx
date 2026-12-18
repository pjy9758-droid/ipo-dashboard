// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { CompeteBoard } from '@/components/CompeteBoard';
import { rec } from '../helpers/record';

afterEach(cleanup);
const L = (id: string, uw: string, listing: string) => rec({ id, name: id,
  dates: { listing, preReviewFiled: `${listing.slice(0, 4)}-01-01`, reviewResult: `${listing.slice(0, 4)}-03-02`, registrationFiled: `${listing.slice(0, 4)}-04-01` },
  reviewOutcome: 'approved', preReview: { sponsors: [uw] }, offer: { underwriters: [uw], finalPrice: 10_000, amountKrw: 200e8 } });
const rs = [L('a', 'NH투자증권', '2026-05-01'), L('b', 'NH투자증권', '2025-05-01'), L('old', '삼성증권', '2019-05-01')];

describe('주관사 경쟁력', () => {
  it('shows one analysis at a time in one area, switched by buttons, defaulting to the last 3 years', () => {
    render(<CompeteBoard records={rs} codes={{ a: '21210', b: '26110' }} today="2026-12-18" asOf="2026-12-18" />);
    const tabs = within(screen.getByTestId('compete-tabs')).getAllByRole('button').map(b => b.textContent);
    expect(tabs).toEqual(['업종 전문성', '규모별 점유율', '예비심사 승인율', '청구→상장 기간']);
    expect((screen.getByLabelText('시작 연도') as HTMLSelectElement).value).toBe('2024');
    expect(screen.getByTestId('sector')).toBeTruthy();
    expect(screen.queryByTestId('durations')).toBeNull();            // 한 번에 하나만
    expect(within(screen.getByTestId('sector')).queryByText('삼성')).toBeNull();   // 2019년 딜은 기간 밖
    fireEvent.click(screen.getByRole('button', { name: '청구→상장 기간' }));
    expect(screen.queryByTestId('sector')).toBeNull();
    const nh = within(screen.getByTestId('durations')).getByText('NH').closest('tr')!;
    expect(nh.textContent).toContain('60일');
    expect(nh.getAttribute('data-few')).toBe('true');
  });
  it('widening the range brings older deals in', () => {
    render(<CompeteBoard records={rs} codes={{}} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '예비심사 승인율' }));
    fireEvent.change(screen.getByLabelText('시작 연도'), { target: { value: '2016' } });
    expect(within(screen.getByTestId('approval')).getByText('삼성')).toBeTruthy();
  });
});
