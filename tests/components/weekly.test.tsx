// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { WeeklyBoard } from '@/components/WeeklyBoard';
import { SiteNav } from '@/components/SiteNav';
import { rec } from '../helpers/record';

afterEach(cleanup);
const T = '2026-12-18';
const rs = [
  rec({ id: 'd', name: '수요사', dates: { demandForecastStart: '2026-12-09', demandForecastEnd: '2026-12-15' },
    offer: { finalPrice: 12_000, priceBandLow: 9_000, priceBandHigh: 11_000, underwriters: ['유진투자증권'] }, results: { institutionalCompetition: 900, lockupRatio: 0.2 } }),
  rec({ id: 'l', name: '상장사', dates: { listing: '2026-12-16' }, offer: { finalPrice: 10_000 }, prices: { firstDayClose: 18_000, latest: 15_000 } }),
  rec({ id: 'x', name: '지난주상장', dates: { listing: '2026-12-10' }, offer: { finalPrice: 5_000 }, prices: { firstDayClose: 6_000 } }),
];

describe('WeeklyBoard', () => {
  it('opens on this week with a one-line summary and sections', () => {
    render(<WeeklyBoard records={rs} today={T} asOf={T} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('12.14 ~ 12.20');
    expect(screen.getByTestId('wk-summary').textContent).toContain('상장 1곳');
    expect(screen.getByTestId('wk-summary').textContent).toContain('첫날 평균 +80.0%');
    const demand = screen.getByTestId('wk-demand');
    expect(within(demand).getByRole('link', { name: '수요사' }).getAttribute('href')).toMatch(/\/company\/d\/?$/);
    expect(demand.textContent).toContain('900.0:1'); expect(demand.textContent).toContain('20.0%'); expect(demand.textContent).toContain('유진');
    expect(screen.getByTestId('wk-listed').textContent).toContain('+80.0%');
  });
  it('steps back to last week and forward again', () => {
    render(<WeeklyBoard records={rs} today={T} asOf={T} />);
    fireEvent.click(screen.getByRole('button', { name: '지난 주' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('12.7 ~ 12.13');
    expect(screen.getByTestId('wk-listed').textContent).toContain('지난주상장');
    fireEvent.click(screen.getByRole('button', { name: '이번 주' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('12.14');
  });
  it('says so for an empty section instead of an empty table', () => {
    render(<WeeklyBoard records={rs} today={T} asOf={T} />);
    expect(screen.getByTestId('wk-results').textContent).toContain('없음');
  });
});

describe('nav', () => {
  it('has a 주간 리포트 link', () => {
    render(<SiteNav current="weekly" />);
    expect(screen.getAllByRole('link', { name: '주간 리포트' })[0].getAttribute('href')).toMatch(/^\/weekly\/?$/);
  });
});

describe('다음 주로 넘기기', () => {
  it('can look ahead up to four weeks, marked as planned', () => {
    render(<WeeklyBoard records={[]} today="2026-12-18" asOf="2026-12-18" />);
    const next = screen.getByRole('button', { name: '다음 주' });
    expect(next.hasAttribute('disabled')).toBe(false);
    fireEvent.click(next);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('12.21 ~ 12.27');
    expect(screen.getByTestId('wk-planned').textContent).toContain('예정');
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole('button', { name: '다음 주' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('1.11 ~ 1.17');
    expect(screen.getByRole('button', { name: '다음 주' }).hasAttribute('disabled')).toBe(true);
  });
  it('this week and past weeks are not marked as planned', () => {
    render(<WeeklyBoard records={[]} today="2026-12-18" asOf="2026-12-18" />);
    expect(screen.queryByTestId('wk-planned')).toBeNull();
  });
});

describe('주간 리포트 on phones', () => {
  it('each table names the columns it hides on phones, keeping date, company and the key result', () => {
    const { container } = render(<WeeklyBoard records={[]} today="2026-12-18" asOf="2026-12-18" />);
    const css = [...container.querySelectorAll('style')].map(x => x.textContent).join('\n');
    expect(css).toContain('@media (max-width: 640px)');
    expect(css).toContain('[data-testid="wk-demand"] th:nth-child(3)');
    expect(css).not.toContain('[data-testid="wk-demand"] th:nth-child(6)');   // 기관경쟁률은 남김
    expect(css).toContain('[data-testid="wk-subscription"] th:nth-child(4)');
    expect(css).not.toContain('[data-testid="wk-subscription"] th:nth-child(5)');  // 일반경쟁률은 남김
  });
});

describe('주간 요약 줄바꿈', () => {
  it('keeps each comma with the part before it, so a wrapped line never starts with a comma', () => {
    render(<WeeklyBoard records={[]} today="2026-12-16" asOf="2026-12-16" />);
    const parts = [...screen.getByTestId('wk-summary').querySelectorAll('span')].map(x => x.textContent ?? '');
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.startsWith(',')).toBe(false);
    for (const p of parts.slice(0, -1)) expect(p.endsWith(',')).toBe(true);
  });
});

it('심사 결과는 승인과 미승인·철회를 나눠 보인다 (사용자 요청, 2026-12-29)', () => {
  const r = (name: string, day: string, reviewOutcome: 'approved' | 'withdrawn') => rec({ id: name, name, dates: { preReviewFiled: '2026-09-01', reviewResult: day }, reviewOutcome });
  render(<WeeklyBoard records={[r('철', '2026-12-14', 'withdrawn'), r('승', '2026-12-17', 'approved')]} today={T} asOf={T} />);
  const box = screen.getByTestId('wk-results'); expect([...box.querySelectorAll('[data-group]')].map(e => e.textContent)).toEqual(['승인 1곳', '미승인, 철회 1곳']); expect(within(box).getAllByRole('link').map(a => a.textContent)).toEqual(['승', '철']);
});
