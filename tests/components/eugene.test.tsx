// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { EugeneBoard } from '@/components/EugeneBoard';
import type { EugeneHolding } from '@/lib/eugene';

afterEach(cleanup);
const h = (over: Partial<EugeneHolding>): EugeneHolding =>
  ({ recordId: 'r', company: '유캐스트', listing: '2026-11-30', kind: 'obligation', shares: 24_000, source: 'https://dart/x', ...over });

describe('EugeneBoard', () => {
  const rows = [
    h({ kind: 'investment', shares: 76_923, sellableFrom: '2027-05-30' }),
    h({ kind: 'warrant', shares: 40_000, pricePerShare: 19_000, sellableFrom: '2027-02-28', until: '2028-05-30' }),
    h({ company: '코스모로보틱스', listing: '2026-05-11', kind: 'obligation', shares: 62_550, sellableFrom: '2027-05-11' }),
    h({ company: '옛회사', kind: 'unsubscribed', shares: 5, sellableFrom: '2024-01-01' }),
    h({ company: '상장전', listing: undefined, kind: 'obligation', shares: 1_000 }),
  ];
  it('lists visible holdings by the date they can be sold, with D-day', () => {
    render(<EugeneBoard holdings={rows} today="2026-12-15" asOf="2026-12-15" />);
    const body = screen.getAllByTestId('holding');
    expect(body.map(r => within(r).getByTestId('company').textContent)).toEqual(['유캐스트', '코스모로보틱스', '유캐스트', '상장전']);
    expect(within(body[0]).getByText('신주인수권')).toBeTruthy();
    expect(within(body[0]).getByTestId('when').textContent).toBe('2027-02-28D-75');
    expect(within(body[0]).getByText(/2028-05-30까지 행사/)).toBeTruthy();
  });
  it('a holding already sellable says so; one not listed yet says 상장 전', () => {
    render(<EugeneBoard holdings={[h({ sellableFrom: '2026-12-01' }), h({ listing: undefined })]} today="2026-12-15" asOf="2026-12-15" />);
    const body = screen.getAllByTestId('holding');
    expect(within(body[0]).getByTestId('when').textContent).toBe('2026-12-01매도 가능');
    expect(within(body[1]).getByTestId('when').textContent).toBe('상장 전');
  });
  it('empty data explains why', () => {
    render(<EugeneBoard holdings={[]} today="2026-12-15" asOf="2026-12-15" />);
    expect(screen.getByText(/표시할 물량이 없습니다/)).toBeTruthy();
  });
  it('shows 취득가, 현재가, 수익률 and 평가손익 from the latest price', () => {
    render(<EugeneBoard holdings={[h({ shares: 1000, pricePerShare: 10_000, sellableFrom: '2027-01-01' })]} today="2026-12-15" asOf="2026-12-15"
      prices={{ r: { latest: 15_000, latestDate: '2026-12-12' } }} />);
    const head = screen.getAllByRole('columnheader').map(c => c.textContent);
    for (const t of ['취득가', '현재가', '수익률', '평가손익']) expect(head).toContain(t);
    expect(screen.getByTestId('cost').textContent).toBe('10,000원');
    expect(screen.getByTestId('price').textContent).toContain('15,000원');
    expect(screen.getByTestId('ret').textContent).toBe('+50.0%');
    expect(screen.getByTestId('gain').textContent).toBe('+0.1억');   // 평가손익은 억 단위, 소수점 한 자리 (5,000,000원)
  });

  it('신주인수권 below the exercise price is not shown as a loss', () => {
    render(<EugeneBoard holdings={[h({ kind: 'warrant', shares: 40_000, pricePerShare: 19_000, sellableFrom: '2027-02-28' })]} today="2026-12-15" asOf="2026-12-15"
      prices={{ r: { latest: 9_300 } }} />);
    expect(screen.getByTestId('ret').textContent).toBe('행사가 미달');
    expect(screen.getByTestId('gain').textContent).toBe('–');
    expect(screen.getByTestId('ret').className).not.toMatch(/down/);
  });
  it('says only quantities confirmable in disclosures are shown', () => {
    render(<EugeneBoard holdings={[h({ sellableFrom: '2027-01-01' })]} today="2026-12-15" asOf="2026-12-15" prices={{}} />);
    expect(screen.getByRole('banner').textContent).toContain('공시에서 확인할 수 있는 물량만');
  });
  it('large gains are written in 억', () => {
    render(<EugeneBoard holdings={[h({ shares: 111_447, pricePerShare: 19_000, sellableFrom: '2027-01-01' })]} today="2026-12-15" asOf="2026-12-15"
      prices={{ r: { latest: 9_300 } }} />);
    expect(screen.getByTestId('gain').textContent).toBe('-10.8억');
  });
  it('small gains are still written in 억', () => {
    render(<EugeneBoard holdings={[h({ shares: 20_850, pricePerShare: 6_000, sellableFrom: '2027-01-01' })]} today="2026-12-15" asOf="2026-12-15"
      prices={{ r: { latest: 5_990 } }} />);
    expect(screen.getByTestId('gain').textContent).toBe('-0.0억');   // -208,500원, 한 자리로 반올림
  });
});
