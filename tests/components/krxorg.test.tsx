// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { KrxOrg } from '@/components/KrxOrg';
import { KRX_ORG } from '@/lib/krx-org';

afterEach(cleanup);
describe('KrxOrg', () => {
  it('shows each 본부 with its listing departments and teams', () => {
    render(<KrxOrg org={KRX_ORG} />);
    const kosdaq = screen.getByTestId('hq-코스닥시장본부');
    expect(within(kosdaq).getByText('기술기업상장부')).toBeTruthy();
    expect(within(kosdaq).getByText('기술상장심사3팀')).toBeTruthy();
    expect(within(screen.getByTestId('hq-유가증권시장본부')).getByText('상장심사팀')).toBeTruthy();
  });
  it('every head name carries its source, and the page says the data is from news reports as of a date', () => {
    render(<KrxOrg org={KRX_ORG} />);
    expect(screen.getByTestId('org-asof').textContent).toContain(KRX_ORG.asOf);
    const links = screen.getAllByRole('link', { name: /출처/ });
    expect(links.length).toBeGreaterThan(0);
    for (const hq of KRX_ORG.hqs) for (const d of hq.depts) {
      if (d.head) expect(KRX_ORG.sources.some(s => s.id === d.source)).toBe(true);
      for (const t of d.teams) if (t.head) expect(KRX_ORG.sources.some(s => s.id === t.source)).toBe(true);
    }
  });
});
