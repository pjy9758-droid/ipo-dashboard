// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { Dashboard } from '@/components/Dashboard';
import type { Meta } from '@/lib/types';
import { rec } from '../helpers/record';

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); });

const okMeta: Meta = { updatedAt: '2026-12-14T22:00:00.000Z', sources: { kind: { ok: true, count: 3 }, dart: { ok: true, count: 1 } } };
const records = [
  rec({ id: 'a', name: '일반바이오', dates: { preReviewFiled: '2026-06-01', registrationFiled: '2026-11-20', demandForecastStart: '2026-12-10' }, financials: { revenue: 6323, netIncome: -3536 } }),
  rec({ id: 'b', name: '엔에이치스팩1호', listingType: 'spac', dates: { preReviewFiled: '2026-07-01', registrationFiled: '2026-11-20', demandForecastStart: '2026-12-11' } }),
  rec({ id: 'c', name: '심사중테크', dates: { preReviewFiled: '2026-11-01' } }),
];
const TODAY = '2026-12-15';

describe('Dashboard', () => {
  it('turning off 스팩 removes SPACs from the pipeline and the list', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const flow = screen.getByTestId('pipeline');
    expect(within(flow).getByTestId('stage-demand_forecast').textContent).toContain('2');
    expect(screen.getByText('엔에이치스팩1호')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '스팩' }));
    expect(within(flow).getByTestId('stage-demand_forecast').textContent).toContain('1');
    expect(screen.queryByText('엔에이치스팩1호')).toBeNull();
    expect(window.location.search).toContain('types=');
  });

  it('list shows the latest revenue and net income', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const fin = screen.getByText('일반바이오').closest('a')!.querySelector('[data-testid="fin"]')!;
    expect(fin.textContent).toContain('63억');
    expect(fin.textContent).toContain('-35억');
  });
  it('filter state is read from the URL', () => {
    window.history.replaceState(null, '', '/?types=general,reit,transfer,spac_merger');
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(screen.queryByText('엔에이치스팩1호')).toBeNull();
  });

  it('competition median shows — when no record has one', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(screen.getByTestId('fact-competition').textContent).toContain('—');
  });

  it('warns when a source failed', () => {
    render(<Dashboard records={records} meta={{ ...okMeta, sources: { ...okMeta.sources, kind: { ok: false, count: 0, error: 'x' } } }} today={TODAY} />);
    expect(screen.getByText(/일부 출처 수집 실패/)).toBeTruthy();
  });

  it('shows last update time in KST', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(screen.getByText(/마지막 갱신 2026-12-15 07:00/)).toBeTruthy();
  });

  it('rows link to the company page', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(screen.getByText('일반바이오').closest('a')?.getAttribute('href')).toMatch(/^\/company\/a\/?$/);
  });
});
