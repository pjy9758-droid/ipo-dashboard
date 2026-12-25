// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SubscriptionBoard } from '@/components/SubscriptionBoard';
import { rec } from '../helpers/record';

afterEach(cleanup);
const T = '2026-12-25', one = (id: string, x: object) => rec({ id, name: id, ...x } as never);
const rs = [
  one('늦은곳', { dates: { subscriptionStart: '2027-01-21', subscriptionEnd: '2027-01-22', refund: '2027-01-26', listing: '2027-02-03' }, offer: { priceBandLow: 5000, priceBandHigh: 6000, underwriters: ['가나증권'] } }),
  one('이른곳', { dates: { subscriptionStart: '2027-01-11', subscriptionEnd: '2027-01-12' }, offer: { underwriters: [] } }),
  one('스팩', { listingType: 'spac', dates: { subscriptionStart: '2027-01-13', subscriptionEnd: '2027-01-14' }, offer: { priceBandLow: 2000, underwriters: ['가나증권'] } }),
  one('지난곳', { dates: { subscriptionStart: '2026-12-07', subscriptionEnd: '2026-12-08' }, offer: { finalPrice: 8000, priceBandLow: 7000, priceBandHigh: 9000, underwriters: ['가나증권'] } }),
  one('접은곳', { offerWithdrawn: true, dates: { subscriptionStart: '2027-01-15', subscriptionEnd: '2027-01-16' } }),
];
const show = (r = rs) => render(<SubscriptionBoard records={r} today={T} />);
const names = () => screen.getAllByTestId('sub-row').map(r => r.querySelector('a')!.textContent);
const row = (n: string) => screen.getAllByTestId('sub-row').find(r => r.textContent!.includes(n))!.textContent!;

describe('청약 한눈에 보기', () => {
  it('opens on the month of the next subscription, one row per company in date order, withdrawn offers left out', () => {
    show(); expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2027년 1월 청약 3곳');
    expect(names()).toEqual(['이른곳', '스팩', '늦은곳']);
    expect(screen.getAllByTestId('sub-row')[0].querySelector('a')!.getAttribute('href')).toMatch(/^\/company\//);
  });
  it('writes the subscription days, price, refund, listing and lead broker, 미정 where unknown', () => {
    show(); for (const x of ['27.1.21~22', '목금', '희망 5,000~6,000원', '27.1.26', '27.2.3', '가나']) expect(row('늦은곳'), x).toContain(x);
    expect(row('이른곳').match(/미정/g)!.length).toBeGreaterThanOrEqual(4);
    expect(row('스팩')).toContain('2,000원'); expect(row('스팩')).not.toContain('희망');
  });
  it('moves by month and stops where there is nothing more', () => {
    show(); expect((screen.getByRole('button', { name: '다음 달' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '이전 달' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2026년 12월 청약 1곳'); expect(row('지난곳')).toContain('확정 8,000원');
    expect((screen.getByRole('button', { name: '이전 달' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('says so when a month has none', () => { show([]); expect(document.body.textContent).toContain('이 달에 잡힌 청약이 없습니다'); });
  it('has no casual tone or middots and uses the shared frame', () => {
    show(); expect(document.body.textContent).not.toMatch(/에요|해요|·/);
    expect(readFileSync('src/components/subscriptions.module.css', 'utf8')).toMatch(/^\.wrap \{ max-width: 1440px; margin: 0 auto; padding: 48px 48px /m);
  });
});
