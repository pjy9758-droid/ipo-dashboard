// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { CompanyDetail } from '@/components/CompanyDetail';
import { rec } from '../helpers/record';

afterEach(cleanup);

const full = rec({
  id: '00566418-20260701', name: '엠디에스코리아', market: 'KOSDAQ', corpCode: '00566418', reviewOutcome: 'approved',
  dates: { preReviewFiled: '2026-07-01', reviewResult: '2026-09-10', registrationFiled: '2026-11-17',
    demandForecastStart: '2026-12-03', demandForecastEnd: '2026-12-09', subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15', listing: '2026-12-23' },
  offer: { priceBandLow: 9500, priceBandHigh: 11500, finalPrice: 11500, shares: 2250000, amountKrw: 25_875_000_000, underwriters: ['미래에셋증권'] },
  results: { institutionalCompetition: 879.92, lockupRatio: 0.0107, retailCompetition: 523.63 },
  prices: { firstDayClose: 23000 },
  links: { dart: 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261117000221', kind: 'https://kind.krx.co.kr/x' },
});

describe('CompanyDetail', () => {
  it('shows first-day return against the final price', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.getByTestId('first-day-return').textContent).toBe('+100.0%');
  });
  it('shows competition, lock-up and band position', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.getByText('879.9:1')).toBeTruthy();
    expect(screen.getByText('1.07%')).toBeTruthy();
    expect(screen.getByText('523.6:1')).toBeTruthy();
    expect(screen.getByText('밴드 상단')).toBeTruthy();
  });
  it('missing values render as —', () => {
    render(<CompanyDetail record={rec({ name: '빈회사', dates: { preReviewFiled: '2026-11-01' } })} today="2026-12-24" />);
    expect(screen.getByTestId('first-day-return').textContent).toBe('—');
    expect(screen.getByTestId('competition').textContent).toBe('—');
  });
  it('links to DART and KIND originals', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.getByRole('link', { name: /DART/ }).getAttribute('href')).toBe(full.links.dart);
    expect(screen.getByRole('link', { name: /KIND/ }).getAttribute('href')).toBe(full.links.kind);
  });
});
