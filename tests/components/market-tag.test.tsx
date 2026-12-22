// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MarketTag } from '@/components/MarketTag';
import { ListingsBoard } from '@/components/ListingsBoard';
import { Dashboard } from '@/components/Dashboard';
import { rec } from '../helpers/record';

afterEach(cleanup);
describe('market colors', () => {
  it('each market gets its own tag', () => {
    render(<><MarketTag market="KOSPI" /><MarketTag market="KOSDAQ" /><MarketTag market="KONEX" /></>);
    for (const [t, m] of [['코스피', 'KOSPI'], ['코스닥', 'KOSDAQ'], ['코넥스', 'KONEX']]) expect(screen.getByText(t).getAttribute('data-market')).toBe(m);
  });
  it('상장 리스트 시장 column and the home list use the tag', () => {
    const r = [rec({ id: 'a', name: '피회사', market: 'KOSPI', dates: { listing: '2026-03-02' }, offer: { finalPrice: 1000 } }),
      rec({ id: 'b', name: '닥회사', market: 'KOSDAQ', dates: { listing: '2026-03-03' }, offer: { finalPrice: 1000 } })];
    render(<ListingsBoard records={r} today="2026-12-15" asOf="2026-12-15" />);
    expect(document.querySelectorAll('table [data-market="KOSPI"]').length).toBe(1);
    expect(document.querySelectorAll('table [data-market="KOSDAQ"]').length).toBe(1);
    cleanup();
    render(<Dashboard records={r} meta={{ updatedAt: '2026-12-15T00:00:00Z', sources: {} } as never} today="2026-12-15" />);
    fireEvent.click(screen.getByRole('tab', { name: /^상장 \d/ }));
    expect(document.querySelectorAll('[data-testid="company-list"] [data-market]').length).toBe(2);
  });
});
