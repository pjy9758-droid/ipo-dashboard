// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { HomePricing } from '@/components/HomePricing';
import { rec } from '../helpers/record';

afterEach(cleanup);
const L = (id: string, listing: string, finalPrice: number, close: number | undefined, extra = {}) =>
  rec({ id, name: id, listingType: 'general', dates: { listing }, offer: { priceBandLow: 8000, priceBandHigh: 10000, finalPrice }, prices: close ? { firstDayClose: close } : {}, results: { institutionalCompetition: 100 }, ...extra });
const rs = [L('a', '2026-10-01', 10000, 25000), L('b', '2026-11-01', 12000, 13000), L('c', '2026-12-01', 7000, 6000), L('today', '2026-12-22', 10000, undefined),
  L('q3', '2026-08-01', 8000, 7000), L('q1', '2026-02-01', 10000, 11000), L('old', '2025-11-01', 10000, 11000),
  L('merge', '2026-12-02', 10000, 10000, { listingType: 'spac_merger' }), L('tr', '2026-12-03', 10000, 10000, { listingType: 'transfer' })];

describe('홈: 확정공모가와 첫날 수익률', () => {
  it('on PC, three groups with a row per quarter, oldest first, general listings only', () => {
    render(<HomePricing rows={rs} today="2026-12-22" onPick={() => {}} />); const pc = within(screen.getByTestId('hp-pc'));
    expect(pc.getAllByRole('heading', { level: 4 }).map(h => h.textContent)).toEqual(['희망가 상단 이상 확정', '첫날 공모가 위 마감', '경쟁률 중간값']);
    const band = pc.getAllByTestId('hp-band').map(x => x.textContent), first = pc.getAllByTestId('hp-first').map(x => x.textContent);
    expect(band.map(t => t!.slice(0, 7))).toEqual(['25년 4분기', '26년 1분기', '26년 3분기', '26년 4분기']);
    expect(band[3]).toBe('26년 4분기75%3/4곳');        // 10000·12000·10000 / 4
    expect(first[3]).toBe('26년 4분기67%2/3곳');       // 종가가 나온 3곳 중 2곳
    expect(pc.getAllByTestId('hp-listed').map(x => x.textContent)).toEqual(['1곳', '1곳', '1곳', '4곳']);
    for (const l of ['상단 초과', '밴드 내', '하단 미만', '100% 이상', '공모가 하회']) expect(pc.getAllByText(l)).toHaveLength(1);
  });
  it('shows both median competition ratios', () => {
    render(<HomePricing rows={[L('x', '2026-12-01', 10000, 11000, { results: { institutionalCompetition: 100, retailCompetition: 900 } })]} today="2026-12-22" onPick={() => {}} />);
    expect(screen.getByTestId('hp-inst').textContent).toBe('100.0:1'); expect(screen.getByTestId('hp-retail').textContent).toBe('900.0:1');
  });
  it('a row opens the companies behind its number', () => {
    const pick = vi.fn(); render(<HomePricing rows={rs} today="2026-12-22" onPick={pick} />); const pc = within(screen.getByTestId('hp-pc'));
    fireEvent.click(pc.getAllByTestId('hp-band')[3]); expect(pick.mock.calls[0]).toEqual(['26년 4분기 상단 이상 확정', ['today', 'b', 'a']]);
    fireEvent.click(pc.getAllByTestId('hp-first')[3]); expect(pick.mock.calls[1]).toEqual(['26년 4분기 첫날 공모가 위 마감', ['b', 'a']]);
    fireEvent.click(pc.getAllByTestId('hp-listed')[3]); expect(pick.mock.calls[2][1]).toHaveLength(4);
  });
  it('경쟁률도 옆 묶음처럼 줄 전체를 누른다 (사용자 요청, 2026-12-29)', () => {
    const pick = vi.fn(); render(<HomePricing rows={rs} today="2026-12-22" onPick={pick} />);
    const row = screen.getAllByTestId('hp-inst')[3].closest('button')!; expect(row.textContent).toContain('26년 4분기'); expect(row.textContent).toContain('4곳'); expect(row.querySelector('button')).toBeNull();
    fireEvent.click(screen.getAllByTestId('hp-inst')[3]); expect(pick.mock.calls[0][0]).toBe('26년 4분기 상장'); expect(pick.mock.calls[0][1]).toHaveLength(4);
  });
  it('phones use the same three groups: every quarter is a row with its bar, share and count', () => {
    render(<HomePricing rows={rs} today="2026-12-22" onPick={() => {}} />); expect(screen.queryByTestId('hp-phone')).toBeNull();
    const n = screen.getAllByTestId('hp-band').length; expect(screen.getAllByTestId('hp-quarter')).toHaveLength(n);
    expect(screen.getAllByTestId('hp-quarter').map(x => x.textContent)).toEqual(screen.getAllByTestId('hp-band').map(x => x.querySelector('em')!.textContent));
    const css = readFileSync('src/components/homepricing.module.css', 'utf8'); expect(css).toMatch(/@media \(max-width: 960px\) \{[^@]*\.pc \{ display: block;/); expect(css).not.toContain('.phone');
  });
});
describe('통계의 네 묶음', () => {
  it('sit two by two on narrow PC screens, with the period names shown again', () => {
    expect(readFileSync('src/components/homepricing.module.css', 'utf8')).toMatch(/@media \(min-width: 961px\) and \(max-width: 1199px\) \{[^@]*\.four \{ grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);[^@]*\.four \.ratios em \{ display: block;/);
  });
});
describe('칸과 묶음의 구분', () => {
  const css = readFileSync('src/components/homepricing.module.css', 'utf8');
  it('no thick line of its own: the other blocks have none', () => {
    const head = css.match(/^\.head \{[^}]*\}/m)![0]; expect(head).not.toContain('border');
  });
  it('on phones a stronger line and wider space part the groups, and a group ends without a row line', () => {
    const phone = css.slice(css.indexOf('@media (max-width: 960px)')); expect(phone).toMatch(/\.pc > section:not\(:first-child\) \{ margin-top: 26px; padding-top: 22px; border-top: 1px solid var\(--g300\); \}/);
    expect(phone).toMatch(/\.pc > section > :last-child \{ border-bottom: 0; \}/);
  });
});
