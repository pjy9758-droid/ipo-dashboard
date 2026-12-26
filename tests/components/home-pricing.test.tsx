// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { HomePricing } from '@/components/HomePricing';
import { pricingGroups } from '@/lib/pricing';
import { rec } from '../helpers/record';

afterEach(cleanup);
const L = (id: string, listing: string, finalPrice: number, close: number | undefined, extra = {}) =>
  rec({ id, name: id, listingType: 'general', dates: { listing }, offer: { priceBandLow: 8000, priceBandHigh: 10000, finalPrice }, prices: close ? { firstDayClose: close } : {}, results: { institutionalCompetition: 100 }, ...extra });
const rs = [L('a', '2026-10-01', 10000, 25000), L('b', '2026-11-01', 12000, 13000), L('c', '2026-12-01', 7000, 6000), L('today', '2026-12-22', 10000, undefined),
  L('q3', '2026-08-01', 8000, 7000), L('q1', '2026-02-01', 10000, 11000), L('old', '2025-11-01', 10000, 11000),
  L('merge', '2026-12-02', 10000, 10000, { listingType: 'spac_merger' }), L('tr', '2026-12-03', 10000, 10000, { listingType: 'transfer' })];

describe('홈: 확정공모가와 첫날 수익률', () => {
  it('shows the last four quarters with listings, oldest first, general listings only', () => {
    render(<HomePricing rows={rs} today="2026-12-22" onPick={() => {}} />);
    expect(screen.getAllByTestId('hp-q').map(q => within(q).getByRole('heading', { level: 4 }).textContent)).toEqual(['25년 4분기', '26년 1분기', '26년 3분기', '26년 4분기']);
    const q4 = screen.getAllByTestId('hp-q')[3];
    expect(within(q4).getByTestId('hp-listed').textContent).toBe('상장 4곳');
    expect(within(q4).getByTestId('hp-band').textContent).toContain('75%');       // 10000·12000·10000 / 4
    expect(within(q4).getByTestId('hp-first').textContent).toContain('67%');      // 종가가 나온 3곳 중 2곳
    expect(within(q4).getByTestId('hp-first').textContent).toContain('3곳 중 2곳');
  });
  it('shows the median retail subscription rate under the institutional one', () => {
    const r = (id: string, x?: number) => L(id, '2026-11-02', 10000, 11000, { results: { institutionalCompetition: 100, ...(x ? { retailCompetition: x } : {}) } });
    render(<HomePricing rows={[r('x', 500), r('y', 1500), r('z', 900), r('none')]} today="2026-12-22" onPick={() => {}} />);
    const q = screen.getByTestId('hp-q');
    expect(within(q).getByTestId('hp-inst').textContent).toBe('기관경쟁률 중간값100.0:1');
    expect(within(q).getByTestId('hp-retail').textContent).toBe('일반경쟁률 중간값900.0:1');
  });
  it('each number opens the companies behind it', () => {
    const pick = vi.fn(); render(<HomePricing rows={rs} today="2026-12-22" onPick={pick} />);
    const q4 = screen.getAllByTestId('hp-q')[3];
    fireEvent.click(within(q4).getByTestId('hp-band')); expect(pick.mock.calls[0]).toEqual(['26년 4분기 상단 이상 확정', ['today', 'b', 'a']]);
    fireEvent.click(within(q4).getByTestId('hp-first')); expect(pick.mock.calls[1]).toEqual(['26년 4분기 첫날 공모가 위 마감', ['b', 'a']]);
    fireEvent.click(within(q4).getByTestId('hp-listed')); expect(pick.mock.calls[2][1]).toHaveLength(4);
  });
  it('the statistics table counts general listings only, like its note says', () => {
    expect(pricingGroups(rs, '2026-12-22', 'quarter', 2026).find(q => q.quarter === '2026 4Q')!.listed).toBe(4);
  });
  it('on phones, one table with the quarters side by side: each name once, every number still opens its companies', () => {
    const pick = vi.fn(); render(<HomePricing rows={rs} today="2026-12-22" onPick={pick} />);
    const t = within(screen.getByTestId('hp-phone'));
    expect(t.getAllByTestId('hpp-q').map(x => x.textContent)).toEqual(['25.4분기상장 1곳', '26.1분기상장 1곳', '26.3분기상장 1곳', '26.4분기상장 4곳']);
    for (const name of ['희망가 상단 이상 확정', '첫날 공모가 위 마감', '기관경쟁률 중간값', '일반경쟁률 중간값']) expect(t.getAllByText(name)).toHaveLength(1);
    expect(t.getAllByTestId('hpp-band')[3].textContent).toBe('75%3/4곳'); expect(t.getAllByTestId('hpp-first')[3].textContent).toBe('67%2/3곳');
    expect(t.getAllByTestId('hpp-inst')).toHaveLength(4); expect(t.getAllByTestId('hpp-retail')).toHaveLength(4);
    for (const l of ['상단 초과', '하단 미만', '100% 이상', '공모가 하회']) expect(t.getByText(l)).toBeTruthy();
    fireEvent.click(t.getAllByTestId('hpp-band')[3]); fireEvent.click(t.getAllByTestId('hpp-first')[3]); fireEvent.click(within(t.getAllByTestId('hpp-q')[3]).getByRole('button'));
    expect(pick.mock.calls[0]).toEqual(['26년 4분기 상단 이상 확정', ['today', 'b', 'a']]); expect(pick.mock.calls[1]).toEqual(['26년 4분기 첫날 공모가 위 마감', ['b', 'a']]); expect(pick.mock.calls[2][1]).toHaveLength(4);
  });
  it('the PC cards and the phone table never show together', () => {
    const css = readFileSync('src/components/homepricing.module.css', 'utf-8');
    expect(css).toMatch(/^\.phone \{ display: none; \}/m); expect(css).toMatch(/@media \(max-width: 960px\) \{[\s\S]*\.grid, \.legends \{ display: none; \}[\s\S]*\.phone \{ display: table;/);
  });
});
